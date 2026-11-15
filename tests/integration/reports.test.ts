import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { mockRuntime, scriptedLlm } from "../helpers/ai";
import { extractPdfText } from "../helpers/pdf";
import { feedbackHash } from "@/lib/server-utils";
import { AIProviderError } from "@/lib/ai/errors";
import { resetAIRuntimeCache, setAIRuntimeForTests } from "@/lib/ai";
import { MockJsonLlm } from "@/lib/ai/mock";
import { reportInputSchema } from "@/lib/validations/analytics";
import { generateReport, getReport, listReports } from "@/services/report.service";
import type { AuthContext } from "@/lib/session";
import * as reportsRoute from "@/app/api/reports/route";
import * as reportIdRoute from "@/app/api/reports/[id]/route";
import * as exportRoute from "@/app/api/reports/[id]/export/route";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const ctxOf = (w: World): AuthContext => ({ userId: w.analyst.id, workspaceId: w.ws.id, role: "ANALYST", name: "t", email: "t" });
const input = (o: object = {}) => reportInputSchema.parse(o);

const NOW = new Date("2026-03-15T10:00:00Z");
const DAY = 86_400_000;
const base = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const ago = (now: Date, n: number) => new Date(base(now).getTime() - n * DAY + 12 * 3_600_000);

/** Hand-calculated fixture, relative to `now` so it also works for routes that use the real clock. */
async function seedFixture(ws: string, now: Date, prefix = "") {
  const mk = async (
    days: number,
    content: string,
    sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null,
    score: number | null,
    area: string | null,
    themes: string[],
  ) => {
    const at = ago(now, days);
    const f = await testPrisma.feedback.create({
      data: {
        workspaceId: ws,
        content: prefix + content,
        channel: days % 2 ? "SUPPORT_TICKET" : "APP_STORE_REVIEW",
        customerLabel: `Cust ${days}`,
        sentiment,
        sentimentScore: score,
        featureArea: area,
        classificationStatus: sentiment ? "CLASSIFIED" : "PENDING",
        contentHash: feedbackHash(prefix + content, "X", undefined, at),
        submittedAt: at,
      },
    });
    for (const name of themes) {
      const t = await testPrisma.theme.upsert({
        where: { workspaceId_name: { workspaceId: ws, name } },
        create: { workspaceId: ws, name },
        update: {},
      });
      await testPrisma.feedbackTheme.create({ data: { workspaceId: ws, feedbackId: f.id, themeId: t.id } });
    }
    return f.id;
  };
  return {
    // current period (30d)
    posOnboarding: await mk(1, "Love the onboarding flow, setup took minutes", "POSITIVE", 0.8, "Onboarding", ["Onboarding experience"]),
    negCharged: await mk(1, "Charged twice and support never replied", "NEGATIVE", -0.9, "Billing", ["Billing issues"]),
    negExport: await mk(5, "Invoice export crashes the app every time", "NEGATIVE", -0.6, "Reports", ["Export problems"]),
    negBilling: await mk(3, "Billing page is confusing and slow to load", "NEGATIVE", -0.4, "Billing", ["Billing issues"]),
    neutral: await mk(14, "It works fine, nothing special", "NEUTRAL", 0, null, []),
    unclassified: await mk(23, "Brand new feedback that is not classified yet", null, null, null, []),
    // previous period (30d before)
    prevNeg: await mk(43, "Billing was wrong last month too", "NEGATIVE", -0.5, "Billing", ["Billing issues"]),
    prevPos1: await mk(42, "Great support experience overall", "POSITIVE", 0.7, "Support", []),
    prevPos2: await mk(54, "The reports are really helpful to us", "POSITIVE", 0.6, "Reports", []),
    // outside both periods: must never be counted or quoted, even though it is the most negative of all
    ancient: await mk(100, "Ancient most negative complaint from long ago", "NEGATIVE", -1, "Billing", ["Billing issues"]),
  };
}

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  setAIRuntimeForTests(mockRuntime());
  asUser(null);
});
afterEach(() => {
  setAIRuntimeForTests(null);
  vi.unstubAllEnvs();
  resetAIRuntimeCache();
});

const liveRuntime = (llm: ReturnType<typeof scriptedLlm>["llm"]) =>
  mockRuntime({ provider: "openai", isLive: true, llmModel: "test-model", llm });
const validNarrative = (over: Record<string, unknown> = {}) => ({
  executiveSummary: "LOOP recorded 6 pieces of feedback, up from 3 in the previous period, with 60% of classified feedback negative.",
  sentimentChanges: "The negative share rose by 26.7 percentage points compared with the previous period.",
  complaints: "Billing issues dominated the complaints, with 2 negative mentions.",
  positives: "Onboarding experience drew the only clearly positive feedback.",
  emergingTrends: "Billing issues grew from 1 to 2 mentions.",
  recommendedActions: [{ title: "Investigate Billing issues", rationale: "Both of its mentions were negative.", theme: "Billing issues" }],
  ...over,
});

describe("report statistics (calculated in code, checked against direct queries)", () => {
  it("matches the hand-calculated figures and an independent SQL count", async () => {
    await seedFixture(A.ws.id, NOW);
    const r = await generateReport(ctxOf(A), input(), NOW);
    const s = r.content.stats;
    expect(s).toMatchObject({
      total: 6,
      previousTotal: 3,
      totalChangePct: 100,
      positivePct: 20,
      negativePct: 60,
      negativeChangePoints: 26.7,
      sentiment: { positive: 1, neutral: 1, negative: 3, unclassified: 1, classified: 5 },
    });
    expect(s.topThemes.map((t) => [t.name, t.count, t.previousCount, t.direction, t.negative])).toEqual([
      ["Billing issues", 2, 1, "up", 2],
      ["Export problems", 1, 0, "new", 1],
      ["Onboarding experience", 1, 0, "new", 0],
    ]);
    expect(s.emergingThemes).toEqual(["Billing issues", "Export problems", "Onboarding experience"]);
    expect(s.featureAreas).toEqual([
      { area: "Billing", count: 2, negative: 2 },
      { area: "Reports", count: 1, negative: 1 },
      { area: "Onboarding", count: 1, negative: 0 },
    ]);
    // independent verification straight from the database
    const start = new Date(r.content.period.start),
      end = new Date(r.content.period.end);
    const [raw] = await testPrisma.$queryRaw<{ total: number; neg: number; pos: number }[]>`
      SELECT count(*)::int AS total, (count(*) FILTER (WHERE sentiment = 'NEGATIVE'))::int AS neg, (count(*) FILTER (WHERE sentiment = 'POSITIVE'))::int AS pos
      FROM "Feedback" WHERE "workspaceId" = ${A.ws.id} AND "submittedAt" >= ${start} AND "submittedAt" < ${end}`;
    expect(raw).toEqual({ total: s.total, neg: s.sentiment.negative, pos: s.sentiment.positive });
    expect(s.channels.reduce((n, c) => n + c.count, 0)).toBe(s.total);
  });

  it("quotes are real rows from the period: the strongest sentiment, one per theme first, verbatim, never out-of-period or from another workspace", async () => {
    const ids = await seedFixture(A.ws.id, NOW);
    await seedFixture(B.ws.id, NOW, "Globex: ");
    await testPrisma.feedback.create({
      data: {
        workspaceId: B.ws.id,
        content: "Globex most negative secret",
        channel: "NPS_SURVEY",
        sentiment: "NEGATIVE",
        sentimentScore: -1,
        classificationStatus: "CLASSIFIED",
        contentHash: "gx",
        submittedAt: ago(NOW, 1),
      },
    });
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content.quotes.complaints.map((q) => q.feedbackId)).toEqual([ids.negCharged, ids.negExport, ids.negBilling]);
    expect(r.content.quotes.praise.map((q) => q.feedbackId)).toEqual([ids.posOnboarding]);
    for (const q of [...r.content.quotes.complaints, ...r.content.quotes.praise]) {
      const row = await testPrisma.feedback.findUniqueOrThrow({ where: { id: q.feedbackId } });
      expect(row.workspaceId).toBe(A.ws.id);
      expect(q.content).toBe(row.content); // verbatim
    }
    expect(JSON.stringify(r.content)).not.toMatch(/Ancient|Globex/);
  });

  it("cuts very long quotes at 400 characters and says so", async () => {
    const at = ago(NOW, 1);
    const long = "This is a very long and angry complaint. ".repeat(20);
    await testPrisma.feedback.create({
      data: {
        workspaceId: A.ws.id,
        content: long,
        channel: "NPS_SURVEY",
        sentiment: "NEGATIVE",
        sentimentScore: -0.9,
        classificationStatus: "CLASSIFIED",
        contentHash: "long",
        submittedAt: at,
      },
    });
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content.quotes.complaints[0]).toMatchObject({ truncated: true });
    expect(r.content.quotes.complaints[0].content).toHaveLength(400);
    expect(long.startsWith(r.content.quotes.complaints[0].content.slice(0, -1))).toBe(true);
  });

  it("honours custom periods: both end days are included and nothing outside them is", async () => {
    await seedFixture(A.ws.id, NOW);
    const r = await generateReport(ctxOf(A), input({ from: "2026-03-10", to: "2026-03-14" }), NOW);
    // 03-14 (two items), 03-12 (billing page) and 03-10 (export crash) are in range
    expect(r.content.stats.total).toBe(4);
    expect(r.content.stats.sentiment).toMatchObject({ positive: 1, negative: 3 });
    expect(r.content.period.days).toBe(5);
  });
});

describe("narrative: AI writes the prose, code guards the facts", () => {
  beforeEach(async () => {
    await seedFixture(A.ws.id, NOW);
  });

  it("accepts a valid AI narrative from a live provider and records who wrote it", async () => {
    const { llm, calls } = scriptedLlm(() => validNarrative());
    setAIRuntimeForTests(liveRuntime(llm));
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content).toMatchObject({
      narrativeSource: "ai",
      narrativeNote: null,
      provider: { name: "openai", live: true, model: "test-model" },
    });
    expect(r.content.narrative.executiveSummary).toContain("6 pieces of feedback");
    expect(calls[0].task).toBe("report");
    expect(calls[0].system).toMatch(/do NOT quote customers verbatim/);
  });

  it.each([
    ["invents a statistic", validNarrative({ executiveSummary: "Feedback rose by 83% this period, with 60% negative." }), /83/],
    [
      "fabricates a customer quotation",
      validNarrative({ complaints: 'One customer wrote "the checkout destroyed our whole quarterly revenue plan" and left.' }),
      /quotation/,
    ],
    [
      "recommends action on a theme that does not exist",
      validNarrative({
        recommendedActions: [{ title: "Fix the shipping problem", rationale: "Customers are upset about it.", theme: "Shipping delays" }],
      }),
      /Shipping delays/,
    ],
  ])("rejects a narrative that %s and falls back to the computed one", async (_n, bad, reason) => {
    setAIRuntimeForTests(liveRuntime(scriptedLlm(() => bad).llm));
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content.narrativeSource).toBe("computed");
    expect(r.content.narrativeNote).toMatch(reason);
    expect(JSON.stringify(r.content.narrative)).not.toMatch(/83%|quarterly revenue|Shipping/);
    expect(r.content.narrative.executiveSummary).toContain("6 pieces of feedback"); // computed from real stats
  });

  it("falls back, with an explanation, when the model returns the wrong shape or the provider is down; the report is still saved", async () => {
    setAIRuntimeForTests(liveRuntime(scriptedLlm(() => ({ summary: "oops" })).llm));
    const a = await generateReport(ctxOf(A), input(), NOW);
    expect(a.content).toMatchObject({ narrativeSource: "computed", narrativeNote: expect.stringContaining("required format") });
    setAIRuntimeForTests(
      liveRuntime(
        scriptedLlm(() => {
          throw new AIProviderError("The AI provider returned HTTP 401. Check the API key.", false, 401);
        }).llm,
      ),
    );
    const b = await generateReport(ctxOf(A), input(), NOW);
    expect(b.content.narrativeNote).toContain("unavailable");
    expect(await testPrisma.report.count({ where: { workspaceId: A.ws.id } })).toBe(2);
  });

  it("with the offline mock provider the narrative is labelled as demo output, never as AI-written", async () => {
    setAIRuntimeForTests(mockRuntime({ llm: new MockJsonLlm() }));
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content).toMatchObject({ narrativeSource: "computed", provider: { name: "mock", live: false } });
    expect(r.content.narrativeNote).toMatch(/Demo AI/);
  });

  it("without a configured provider the report is still produced from the statistics, clearly labelled", async () => {
    setAIRuntimeForTests(null);
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    resetAIRuntimeCache();
    const r = await generateReport(ctxOf(A), input(), NOW);
    expect(r.content).toMatchObject({
      narrativeSource: "computed",
      provider: { name: "none", live: false },
      narrativeNote: expect.stringContaining("not configured"),
    });
    expect(r.content.stats.total).toBe(6);
    expect(r.content.quotes.complaints.length).toBeGreaterThan(0);
  });
});

describe("saving, history and the API", () => {
  beforeEach(async () => {
    await seedFixture(A.ws.id, new Date());
  });

  it("saves reports, reads them back identically, and lists newest first with headline figures", async () => {
    asUser(A.analyst.id);
    const first = await json(await reportsRoute.POST(jsonReq("POST", { title: "Weekly review" })));
    expect(first.status).toBe(201);
    expect(first.body.data.title).toBe("Weekly review");
    expect(first.body.data.createdBy).toBe("Acme ANALYST");
    const second = await json(await reportsRoute.POST(jsonReq("POST", { range: "90d" })));
    expect(second.body.data.title).toMatch(/^Voice of Customer: /);
    const fetched = await json(await reportIdRoute.GET(jsonReq("GET"), params(first.body.data.id)));
    expect(fetched.body.data.content).toEqual(first.body.data.content);
    const list = await json(await reportsRoute.GET(jsonReq("GET", undefined, "http://localhost/api/reports")));
    expect(list.body.data.items.map((i: { id: string }) => i.id)).toEqual([second.body.data.id, first.body.data.id]);
    expect(list.body.data.items[1]).toMatchObject({ title: "Weekly review", total: 6, negativePct: 60 });
    expect(list.body.data.total).toBe(2);
  });

  it("validates input and refuses periods with no feedback", async () => {
    asUser(A.analyst.id);
    for (const bad of [
      { range: "1y" },
      { from: "2026-03-01" },
      { from: "2026-03-09", to: "2026-03-01" },
      { title: "x" },
      { title: "y".repeat(121) },
    ]) {
      expect((await reportsRoute.POST(jsonReq("POST", bad))).status, JSON.stringify(bad)).toBe(400);
    }
    const empty = await json(await reportsRoute.POST(jsonReq("POST", { from: "2020-01-01", to: "2020-01-31" })));
    expect(empty.status).toBe(400);
    expect(empty.body.error.message).toMatch(/no feedback in this period/);
    expect(await testPrisma.report.count()).toBe(0);
  });

  it("roles: viewers read and export but cannot create; signed-out users get 401 everywhere", async () => {
    asUser(A.analyst.id);
    const made = (await json(await reportsRoute.POST(jsonReq("POST", {})))).body.data.id as string;
    asUser(A.viewer.id);
    expect((await reportsRoute.POST(jsonReq("POST", {}))).status).toBe(403);
    expect((await reportsRoute.GET(jsonReq("GET"))).status).toBe(200);
    expect((await reportIdRoute.GET(jsonReq("GET"), params(made))).status).toBe(200);
    expect((await exportRoute.GET(jsonReq("GET"), params(made))).status).toBe(200);
    expect(await testPrisma.report.count()).toBe(1);
    asUser(null);
    expect((await reportsRoute.POST(jsonReq("POST", {}))).status).toBe(401);
    expect((await reportsRoute.GET(jsonReq("GET"))).status).toBe(401);
    expect((await reportIdRoute.GET(jsonReq("GET"), params(made))).status).toBe(401);
    expect((await exportRoute.GET(jsonReq("GET"), params(made))).status).toBe(401);
  });

  it("is isolated: another workspace cannot list, read or export these reports, and its own reports contain none of A's data", async () => {
    asUser(A.analyst.id);
    const made = (await json(await reportsRoute.POST(jsonReq("POST", {})))).body.data.id as string;
    await seedFixture(B.ws.id, new Date(), "Globex: ");
    asUser(B.admin.id);
    expect((await reportIdRoute.GET(jsonReq("GET"), params(made))).status).toBe(404);
    expect((await exportRoute.GET(jsonReq("GET"), params(made))).status).toBe(404);
    expect((await json(await reportsRoute.GET(jsonReq("GET", undefined, "http://localhost/api/reports")))).body.data.total).toBe(0);
    const mine = await json(await reportsRoute.POST(jsonReq("POST", {})));
    expect(mine.body.data.content.quotes.complaints.every((q: { content: string }) => q.content.startsWith("Globex: "))).toBe(true);
    expect(await testPrisma.report.count({ where: { workspaceId: A.ws.id } })).toBe(1);
  });

  it("returns a clear 500 (not a crash) if stored report data is damaged", async () => {
    const bad = await testPrisma.report.create({
      data: { workspaceId: A.ws.id, title: "Broken", periodStart: new Date(), periodEnd: new Date(), content: { version: 99 } },
    });
    asUser(A.viewer.id);
    const res = await json(await reportIdRoute.GET(jsonReq("GET"), params(bad.id)));
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("REPORT_CORRUPT");
    const list = await listReports(ctxOf(A));
    expect(list.items[0]).toMatchObject({ title: "Broken", total: null });
  });
});

describe("PDF export endpoint", () => {
  it("returns a real PDF whose content matches the saved report, with safe headers", async () => {
    await seedFixture(A.ws.id, new Date());
    asUser(A.analyst.id);
    const made = (await json(await reportsRoute.POST(jsonReq("POST", { title: "Q1 Voice of Customer" })))).body.data;
    const res = await exportRoute.GET(jsonReq("GET"), params(made.id));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="loop-q1-voice-of-customer-\d{4}-\d{2}-\d{2}\.pdf"$/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
    const text = extractPdfText(bytes);
    for (const needle of [
      "Q1 Voice of Customer",
      "Charged twice and support never replied",
      "Love the onboarding flow",
      "Billing issues",
      "Investigate Billing issues",
    ])
      expect(text).toContain(needle);
    expect(text).toContain(`${made.content.stats.total}`);
    expect(text).not.toContain("Ancient most negative");
  });
});
