import { beforeEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { feedbackHash } from "@/lib/server-utils";
import type { AuthContext } from "@/lib/session";
import * as importRoute from "@/app/api/feedback/import/route";
import * as simulateRoute from "@/app/api/feedback/simulate/route";
import * as bulkRoute from "@/app/api/feedback/bulk/route";
import * as feedbackRoute from "@/app/api/feedback/route";
import * as overviewRoute from "@/app/api/analytics/overview/route";
import * as volumeRoute from "@/app/api/analytics/volume/route";
import * as themesRoute from "@/app/api/analytics/themes/route";
import { getOverview, getSentiment, getThemes, getTrends, getVolume } from "@/services/analytics.service";
import { analyticsQuerySchema } from "@/lib/validations/analytics";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const get = (url: string) => jsonReq("GET", undefined, `http://localhost${url}`);
const ids = (body: { data: { items: { content: string }[] } }) => body.data.items.map((i) => i.content);

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  asUser(null);
});

const csvReq = (text: string, field = "file") => {
  const fd = new FormData();
  fd.append(field, new File([text], "feedback.csv", { type: "text/csv" }));
  return new Request("http://localhost/api/feedback/import", { method: "POST", body: fd });
};
const CSV = [
  "content,channel,customer_label,created_at",
  '"Checkout fails, again and again",support ticket,Acme Co,2026-03-01',
  "Love the new reports page,APP_STORE_REVIEW,iOS user,2026-03-02",
  "Tiny,NPS_SURVEY,x,2026-03-03",
  "Something about fax,FAX,y,2026-03-04",
  "Bad date row here,nps,z,notadate",
  "Love the new reports page,APP_STORE_REVIEW,iOS user,2026-03-02",
].join("\n");

describe("CSV import", () => {
  it("imports valid rows, reports invalid and duplicate rows with spreadsheet row numbers, drops nothing silently", async () => {
    asUser(A.analyst.id);
    const { status, body } = await json(await importRoute.POST(csvReq(CSV)));
    expect(status).toBe(201);
    expect(body.data).toMatchObject({ totalRows: 6, imported: 2, invalid: 3, duplicates: 1 });
    expect(body.data.imported + body.data.invalid + body.data.duplicates).toBe(body.data.totalRows);
    expect(body.data.errors.map((e: { row: number }) => e.row)).toEqual([4, 5, 6, 7]);
    const rows = await testPrisma.feedback.findMany({ where: { workspaceId: A.ws.id } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.classificationStatus === "PENDING")).toBe(true);
    expect(rows.find((r) => r.content.startsWith("Checkout"))?.channel).toBe("SUPPORT_TICKET");
  });

  it("re-importing the same file reports everything valid as already existing", async () => {
    asUser(A.analyst.id);
    await importRoute.POST(csvReq(CSV));
    const { body } = await json(await importRoute.POST(csvReq(CSV)));
    expect(body.data.imported).toBe(0);
    expect(body.data.duplicates).toBe(3); // 2 stored rows + the in-file duplicate
    expect(await testPrisma.feedback.count({ where: { workspaceId: A.ws.id } })).toBe(2);
  });

  it("the same file imports fully into a different workspace (dedupe is per tenant)", async () => {
    asUser(A.analyst.id);
    await importRoute.POST(csvReq(CSV));
    asUser(B.analyst.id);
    const { body } = await json(await importRoute.POST(csvReq(CSV)));
    expect(body.data.imported).toBe(2);
    expect(await testPrisma.feedback.count({ where: { workspaceId: B.ws.id } })).toBe(2);
  });

  it("rejects viewers (403), signed-out users (401), missing files, bad headers and oversized files (400)", async () => {
    asUser(A.viewer.id);
    expect((await importRoute.POST(csvReq(CSV))).status).toBe(403);
    asUser(null);
    expect((await importRoute.POST(csvReq(CSV))).status).toBe(401);
    asUser(A.analyst.id);
    expect((await importRoute.POST(csvReq(CSV, "wrong-field"))).status).toBe(400);
    const badHeader = await json(await importRoute.POST(csvReq("text,source\nhello there,nps")));
    expect(badHeader.status).toBe(400);
    expect(badHeader.body.error.message).toMatch(/Missing required column/);
    expect((await importRoute.POST(csvReq("content,channel\n" + "x".repeat(2 * 1024 * 1024)))).status).toBe(400);
    expect(await testPrisma.feedback.count()).toBe(0);
  });
});

describe("simulated channels", () => {
  it("creates clearly-labelled simulated feedback in the caller's workspace only", async () => {
    asUser(A.analyst.id);
    const { status, body } = await json(await simulateRoute.POST(jsonReq("POST", { count: 12, channel: "NPS_SURVEY" })));
    expect(status).toBe(201);
    expect(body.data.simulated).toBe(true);
    expect(body.data.created + body.data.skipped).toBe(12);
    const rows = await testPrisma.feedback.findMany();
    expect(rows.length).toBe(body.data.created);
    expect(rows.every((r) => r.workspaceId === A.ws.id && r.channel === "NPS_SURVEY" && r.customerLabel?.endsWith("(simulated)"))).toBe(
      true,
    );
  });
  it("works with no body, enforces limits and permissions", async () => {
    asUser(A.analyst.id);
    expect((await simulateRoute.POST(new Request("http://localhost/api/feedback/simulate", { method: "POST" }))).status).toBe(201);
    expect((await simulateRoute.POST(jsonReq("POST", { count: 500 }))).status).toBe(400);
    asUser(A.viewer.id);
    expect((await simulateRoute.POST(jsonReq("POST", { count: 5 }))).status).toBe(403);
  });
});

describe("inbox search and filters", () => {
  const mk = async (ws: string, content: string, extra: Record<string, unknown> = {}) => {
    const submittedAt = (extra.submittedAt as Date) ?? new Date();
    return testPrisma.feedback.create({
      data: {
        workspaceId: ws,
        content,
        channel: "SUPPORT_TICKET",
        contentHash: feedbackHash(content, "SUPPORT_TICKET", undefined, submittedAt),
        submittedAt,
        ...extra,
      },
    });
  };

  it("full-text search stems words, supports quoted phrases, and never returns another workspace's rows", async () => {
    await mk(A.ws.id, "The invoice export is broken again");
    await mk(A.ws.id, "Exporting reports to PDF crashes the app");
    await mk(A.ws.id, "Love the dark mode");
    await mk(B.ws.id, "Globex export feature is missing entirely");
    asUser(A.viewer.id);
    const stem = await json(await feedbackRoute.GET(get("/api/feedback?q=exporting")));
    expect(ids(stem.body).sort()).toEqual(["Exporting reports to PDF crashes the app", "The invoice export is broken again"]);
    const phrase = await json(await feedbackRoute.GET(get('/api/feedback?q="dark mode"')));
    expect(ids(phrase.body)).toEqual(["Love the dark mode"]);
    expect(JSON.stringify(stem.body)).not.toContain("Globex");
  });

  it("treats %, _ and quotes in the search box as plain text without errors", async () => {
    await mk(A.ws.id, "Discount of 100% never applied", { customerLabel: "acme_corp" });
    asUser(A.viewer.id);
    for (const q of ["100%", "acme_corp", '\'; DROP TABLE "Feedback"; --', '"unterminated']) {
      expect((await feedbackRoute.GET(get(`/api/feedback?q=${encodeURIComponent(q)}`))).status).toBe(200);
    }
    expect(ids((await json(await feedbackRoute.GET(get("/api/feedback?q=acme_corp")))).body)).toHaveLength(1);
    expect(await testPrisma.feedback.count()).toBe(1);
  });

  it("filters by sentiment, channel, status, inclusive date range and theme; a foreign theme id matches nothing", async () => {
    const f1 = await mk(A.ws.id, "Negative billing complaint here", {
      sentiment: "NEGATIVE",
      submittedAt: new Date("2026-03-10T23:30:00Z"),
    });
    await mk(A.ws.id, "Positive onboarding praise here", {
      sentiment: "POSITIVE",
      channel: "NPS_SURVEY",
      status: "REVIEWED",
      submittedAt: new Date("2026-03-12T08:00:00Z"),
    });
    await mk(A.ws.id, "Old neutral remark from January", { sentiment: "NEUTRAL", submittedAt: new Date("2026-01-05T08:00:00Z") });
    const themeA = await testPrisma.theme.create({ data: { workspaceId: A.ws.id, name: "Billing" } });
    const themeB = await testPrisma.theme.create({ data: { workspaceId: B.ws.id, name: "Billing" } });
    await testPrisma.feedbackTheme.create({ data: { workspaceId: A.ws.id, feedbackId: f1.id, themeId: themeA.id } });
    asUser(A.analyst.id);
    const q = async (qs: string) => ids((await json(await feedbackRoute.GET(get(`/api/feedback?${qs}`)))).body);
    expect(await q("sentiment=NEGATIVE")).toEqual(["Negative billing complaint here"]);
    expect(await q("channel=NPS_SURVEY")).toEqual(["Positive onboarding praise here"]);
    expect(await q("status=REVIEWED")).toEqual(["Positive onboarding praise here"]);
    expect(await q("from=2026-03-10&to=2026-03-10")).toEqual(["Negative billing complaint here"]); // `to` covers the whole day
    expect((await q("from=2026-03-01&to=2026-03-31")).length).toBe(2);
    expect(await q(`theme=${themeA.id}`)).toEqual(["Negative billing complaint here"]);
    expect(await q(`theme=${themeB.id}`)).toEqual([]);
    expect((await feedbackRoute.GET(get("/api/feedback?from=03-01-2026"))).status).toBe(400);
  });
});

describe("bulk actions", () => {
  it("updates and deletes only the caller's records; foreign ids are ignored and counted honestly", async () => {
    const a1 = await makeFeedback(A.ws.id, "Acme feedback one is here");
    const a2 = await makeFeedback(A.ws.id, "Acme feedback two is here");
    const b1 = await makeFeedback(B.ws.id, "Globex feedback one is here");
    asUser(A.analyst.id);
    const upd = await json(await bulkRoute.POST(jsonReq("POST", { action: "status", ids: [a1.id, a2.id, b1.id], status: "REVIEWED" })));
    expect(upd.body.data).toEqual({ requested: 3, affected: 2 });
    expect((await testPrisma.feedback.findUniqueOrThrow({ where: { id: b1.id } })).status).toBe("NEW");
    const del = await json(await bulkRoute.POST(jsonReq("POST", { action: "delete", ids: [a1.id, b1.id] })));
    expect(del.body.data).toEqual({ requested: 2, affected: 1 });
    expect(await testPrisma.feedback.findUnique({ where: { id: b1.id } })).not.toBeNull();
    expect(await testPrisma.feedback.findUnique({ where: { id: a1.id } })).toBeNull();
  });
  it("blocks viewers and invalid payloads", async () => {
    const a1 = await makeFeedback(A.ws.id, "Acme feedback one is here");
    asUser(A.viewer.id);
    expect((await bulkRoute.POST(jsonReq("POST", { action: "delete", ids: [a1.id] }))).status).toBe(403);
    asUser(A.analyst.id);
    expect((await bulkRoute.POST(jsonReq("POST", { action: "delete", ids: [] }))).status).toBe(400);
    expect((await bulkRoute.POST(jsonReq("POST", { action: "delete", ids: Array(101).fill("x") }))).status).toBe(400);
    expect((await bulkRoute.POST(jsonReq("POST", { action: "explode", ids: ["x"] }))).status).toBe(400);
    expect(await testPrisma.feedback.count()).toBe(1);
  });
});

describe("analytics (hand-calculated fixture)", () => {
  const NOW = new Date("2026-03-15T10:00:00Z");
  const at = (d: string) => new Date(`${d}T12:00:00Z`);
  let ctx: AuthContext;

  async function seed(ws: string) {
    const rows: [
      string,
      string,
      "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null,
      "SUPPORT_TICKET" | "APP_STORE_REVIEW" | "NPS_SURVEY" | "COMMUNITY_POST",
    ][] = [
      // current period (30d to 2026-03-15)
      ["2026-03-14", "cur-pos", "POSITIVE", "APP_STORE_REVIEW"],
      ["2026-03-14", "cur-neg-1", "NEGATIVE", "SUPPORT_TICKET"],
      ["2026-03-10", "cur-neg-2", "NEGATIVE", "SUPPORT_TICKET"],
      ["2026-03-01", "cur-neu", "NEUTRAL", "NPS_SURVEY"],
      ["2026-02-20", "cur-unclassified", null, "COMMUNITY_POST"],
      // previous period (2026-01-15 → 2026-02-14)
      ["2026-02-01", "prev-neg", "NEGATIVE", "SUPPORT_TICKET"],
      ["2026-02-02", "prev-pos-1", "POSITIVE", "SUPPORT_TICKET"],
      ["2026-01-20", "prev-pos-2", "POSITIVE", "NPS_SURVEY"],
      ["2026-01-20", "prev-pos-3", "POSITIVE", "NPS_SURVEY"],
      // outside both
      ["2025-12-01", "ancient", "NEGATIVE", "SUPPORT_TICKET"],
    ];
    const made: Record<string, string> = {};
    for (const [d, content, sentiment, channel] of rows) {
      const f = await testPrisma.feedback.create({
        data: {
          workspaceId: ws,
          content,
          channel,
          sentiment,
          contentHash: feedbackHash(content, channel, undefined, at(d)),
          submittedAt: at(d),
        },
      });
      made[content] = f.id;
    }
    const billing = await testPrisma.theme.create({ data: { workspaceId: ws, name: "Billing" } });
    const onboarding = await testPrisma.theme.create({ data: { workspaceId: ws, name: "Onboarding" } });
    const link = (content: string, themeId: string) =>
      testPrisma.feedbackTheme.create({ data: { workspaceId: ws, feedbackId: made[content], themeId } });
    for (const c of ["cur-neg-1", "cur-neg-2", "cur-neu"]) await link(c, billing.id);
    await link("prev-neg", billing.id);
    await link("cur-pos", onboarding.id);
  }
  beforeEach(async () => {
    await seed(A.ws.id);
    ctx = { userId: A.analyst.id, workspaceId: A.ws.id, role: "ANALYST", name: "x", email: "x" };
  });
  const q = (o: object = {}) => analyticsQuerySchema.parse(o);

  it("overview: counts, percentages of classified feedback, week count and previous-period change", async () => {
    const o = await getOverview(ctx, q(), NOW);
    expect(o).toMatchObject({
      total: 5,
      previousTotal: 4,
      totalChangePct: 25,
      classified: 4,
      unclassified: 1,
      positivePct: 25,
      negativePct: 50,
      negativePctChangePoints: 25,
      newThisWeek: 3,
    });
    expect(o.channels).toEqual(
      expect.arrayContaining([
        { channel: "SUPPORT_TICKET", count: 2 },
        { channel: "APP_STORE_REVIEW", count: 1 },
        { channel: "NPS_SURVEY", count: 1 },
        { channel: "COMMUNITY_POST", count: 1 },
      ]),
    );
  });

  it("overview with a channel filter narrows the numbers but not the channel breakdown", async () => {
    const o = await getOverview(ctx, q({ channel: "SUPPORT_TICKET" }), NOW);
    expect(o).toMatchObject({ total: 2, negativePct: 100, positivePct: 0, newThisWeek: 2 });
    expect(o.channels.reduce((s, c) => s + c.count, 0)).toBe(5);
  });

  it("returns null percentages (not fake zeros) when nothing is classified or the previous period is empty", async () => {
    const o = await getOverview(ctx, q({ range: "7d" }), new Date("2026-03-02T10:00:00Z")); // window 02-24..03-03: only cur-neu
    expect(o.total).toBe(1);
    const empty = await getOverview({ ...ctx, workspaceId: B.ws.id }, q(), NOW);
    expect(empty).toMatchObject({ total: 0, positivePct: null, negativePct: null, totalChangePct: null, negativePctChangePoints: null });
  });

  it("volume: one point per day with real zeros, summing to the total", async () => {
    const { points } = await getVolume(ctx, q(), NOW);
    expect(points).toHaveLength(30);
    expect(points[0].date).toBe("2026-02-14");
    expect(points[29].date).toBe("2026-03-15");
    expect(points.find((p) => p.date === "2026-03-14")?.count).toBe(2);
    expect(points.find((p) => p.date === "2026-03-13")?.count).toBe(0);
    expect(points.reduce((s, p) => s + p.count, 0)).toBe(5);
  });

  it("custom date range is inclusive of both days", async () => {
    const { points } = await getVolume(ctx, q({ from: "2026-03-10", to: "2026-03-14" }), NOW);
    expect(points.map((p) => p.date)).toEqual(["2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14"]);
    expect(points.reduce((s, p) => s + p.count, 0)).toBe(3);
  });

  it("sentiment distribution includes the unclassified bucket", async () => {
    expect(await getSentiment(ctx, q(), NOW)).toEqual({ positive: 1, neutral: 1, negative: 2, unclassified: 1, total: 5 });
  });

  it("themes: counts, negatives, previous-period change, direction and spike flag", async () => {
    const { themes, totalThemes } = await getThemes(ctx, q(), 8, NOW);
    expect(totalThemes).toBe(2);
    expect(themes[0]).toMatchObject({ name: "Billing", count: 3, negative: 2, previousCount: 1, change: 2, direction: "up", spike: true });
    expect(themes[1]).toMatchObject({ name: "Onboarding", count: 1, previousCount: 0, direction: "new", spike: false });
    const { trending } = await getTrends(ctx, q(), NOW);
    expect(trending.map((t) => t.name)).toEqual(["Billing", "Onboarding"]);
  });

  it("analytics never include another workspace's data", async () => {
    await seed(B.ws.id);
    const bCtx = { ...ctx, userId: B.analyst.id, workspaceId: B.ws.id };
    await testPrisma.feedback.deleteMany({ where: { workspaceId: B.ws.id, content: { in: ["cur-pos", "cur-neg-1"] } } });
    expect((await getOverview(bCtx, q(), NOW)).total).toBe(3);
    expect((await getOverview(ctx, q(), NOW)).total).toBe(5);
    const sum = async (c: AuthContext) => (await getVolume(c, q(), NOW)).points.reduce((n, pt) => n + pt.count, 0);
    expect(await sum(bCtx)).toBe(3);
    expect(await sum(ctx)).toBe(5);
    expect((await getSentiment(bCtx, q(), NOW)).total).toBe(3);
    expect((await getThemes(bCtx, q(), 8, NOW)).themes.find((t) => t.name === "Billing")?.count).toBe(2);
    expect((await getThemes(ctx, q(), 8, NOW)).themes.find((t) => t.name === "Billing")?.count).toBe(3);
  });

  it("API: viewers may read, signed-out users get 401, invalid queries get 400", async () => {
    asUser(null);
    expect((await overviewRoute.GET(get("/api/analytics/overview"))).status).toBe(401);
    asUser(A.viewer.id);
    for (const r of [overviewRoute, volumeRoute, themesRoute]) expect((await r.GET(get("/api/analytics/x"))).status).toBe(200);
    expect((await overviewRoute.GET(get("/api/analytics/overview?from=2026-03-01"))).status).toBe(400);
    expect((await overviewRoute.GET(get("/api/analytics/overview?channel=FAX"))).status).toBe(400);
  });
});
