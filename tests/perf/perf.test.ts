import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", async () => (await import("../helpers/http")).authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { analyticsQuerySchema, reportInputSchema } from "@/lib/validations/analytics";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { getOverview, getSentiment, getVolume } from "@/services/analytics.service";
import { listFeedback } from "@/services/feedback.service";
import { generateReport } from "@/services/report.service";
import { listThemesWithStats } from "@/services/theme.service";
import type { AuthContext } from "@/lib/session";

/**
 * Performance smoke test: 5,000 feedback rows and 20 themes in ONE workspace (plus a second workspace so tenant
 * filtering is exercised). Budgets are deliberately generous (CI machines are slow); the point is to catch
 * accidental full scans, N+1 queries or unbounded loads, not to benchmark. Timings are printed.
 */
const ROWS = 5000;
const BUDGET_MS = 2000;
let ctx: AuthContext;
const timings: [string, number][] = [];

async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  const out = await fn();
  const ms = Math.round(performance.now() - t0);
  timings.push([label, ms]);
  expect(ms, `${label} took ${ms}ms`).toBeLessThan(BUDGET_MS);
  return out;
}

beforeAll(async () => {
  await resetDb();
  const A = await makeWorkspace("Acme");
  await makeWorkspace("Globex");
  ctx = { userId: A.analyst.id, workspaceId: A.ws.id, role: "ANALYST", name: "t", email: "t" };
  const ws = A.ws.id;
  await testPrisma.$executeRaw`
    INSERT INTO "Feedback" (id, "workspaceId", content, channel, "customerLabel", "contentHash", sentiment, "sentimentScore", "featureArea", status, "classificationStatus", "submittedAt", "createdAt", "updatedAt")
    SELECT 'perf' || g, ${ws},
      (ARRAY['The export to PDF crashes every time we try','Charged twice on the invoice and nobody replied','Love the new dashboard, very clear','Search is slow with many records','Onboarding checklist was helpful','Please add single sign-on for our security team'])[1 + g % 6] || ' (case ' || g || ')',
      (ARRAY['SUPPORT_TICKET','APP_STORE_REVIEW','NPS_SURVEY','SALES_CALL_NOTE','COMMUNITY_POST'])[1 + g % 5]::"Channel",
      'Customer ' || (g % 200), md5(g::text),
      (ARRAY['POSITIVE','NEUTRAL','NEGATIVE'])[1 + g % 3]::"Sentiment", ((g % 20) - 10) / 10.0, 'Area ' || (g % 8),
      (ARRAY['NEW','REVIEWED','ACTIONED'])[1 + g % 3]::"FeedbackStatus", 'CLASSIFIED',
      now() - ((g % 88) * interval '1 day') - ((g % 12) * interval '1 hour'), now(), now()
    FROM generate_series(1, ${ROWS}) g`;
  await testPrisma.$executeRaw`
    INSERT INTO "Theme" (id, "workspaceId", name, "updatedAt") SELECT 'perfth' || g, ${ws}, 'Theme ' || g, now() FROM generate_series(0, 19) g`;
  await testPrisma.$executeRaw`
    INSERT INTO "FeedbackTheme" (id, "workspaceId", "feedbackId", "themeId")
    SELECT 'perfft' || g, ${ws}, 'perf' || g, 'perfth' || (g % 20) FROM generate_series(1, ${ROWS}) g`;
  await testPrisma.$executeRawUnsafe(`ANALYZE "Feedback"; ANALYZE "FeedbackTheme"; ANALYZE "Theme"`);
}, 120_000);

const q = (o: object = {}) => listFeedbackQuerySchema.parse(o);
const a = (o: object = {}) => analyticsQuerySchema.parse(o);

describe(`with ${ROWS.toLocaleString()} feedback rows in one workspace`, () => {
  it("inbox: first page, a deep page, combined filters, theme filter and full-text search stay fast and correct", async () => {
    const first = await timed("inbox page 1", () => listFeedback(ctx, q()));
    expect(first.total).toBe(ROWS);
    expect(first.items).toHaveLength(20);
    const deep = await timed("inbox page 200", () => listFeedback(ctx, q({ page: 200 })));
    expect(deep.items).toHaveLength(20);
    const filtered = await timed("inbox sentiment+channel+status+dates", () =>
      listFeedback(ctx, q({ sentiment: "NEGATIVE", channel: "SUPPORT_TICKET", status: "ACTIONED", from: "2020-01-01", to: "2100-01-01" })),
    );
    expect(filtered.total).toBeGreaterThan(0);
    const themed = await timed("inbox theme filter", () => listFeedback(ctx, q({ theme: "perfth3" })));
    expect(themed.total).toBe(ROWS / 20);
    const fts = await timed("inbox full-text search", () => listFeedback(ctx, q({ q: "export crashes" })));
    expect(fts.total).toBe(Math.floor(ROWS / 6)); // rows whose text starts with the PDF-export sentence (g % 6 === 0)
    expect(fts.items.every((i) => /export/i.test(i.content))).toBe(true);
    const phrase = await timed("inbox phrase search (rare)", () => listFeedback(ctx, q({ q: '"case 4242"' })));
    expect(phrase.total).toBe(1);
  });

  it("dashboard queries (overview, volume, sentiment, themes) stay fast and add up", async () => {
    const o = await timed("overview 90d", () => getOverview(ctx, a({ range: "90d" })));
    expect(o.total).toBe(ROWS);
    const v = await timed("volume 90d", () => getVolume(ctx, a({ range: "90d" })));
    expect(v.points.reduce((n, p) => n + p.count, 0)).toBe(ROWS);
    const s = await timed("sentiment 90d", () => getSentiment(ctx, a({ range: "90d" })));
    expect(s.positive + s.neutral + s.negative + s.unclassified).toBe(ROWS);
    const t = await timed("themes with stats 90d", () => listThemesWithStats(ctx, a({ range: "90d" })));
    expect(t.themes).toHaveLength(20);
    expect(t.themes.reduce((n, x) => n + x.count, 0)).toBe(ROWS);
  });

  it("a full Voice-of-Customer report (statistics, quotations, narrative, save) completes quickly", async () => {
    const r = await timed("generate report 90d", () => generateReport(ctx, reportInputSchema.parse({ range: "90d" })));
    expect(r.content.stats.total).toBe(ROWS);
    expect(r.content.quotes.complaints.length).toBeGreaterThan(0);
  });

  it("prints the timings", () => {
    console.log("PERF " + timings.map(([l, ms]) => `${l}: ${ms}ms`).join(" | "));
  });
});
