import { beforeEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { feedbackHash } from "@/lib/server-utils";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getInsights, priorityScore } from "@/services/insights.service";
import * as insightsRoute from "@/app/api/insights/route";
import type { AuthContext } from "@/lib/session";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
type Sentiment = "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null;
type Channel = "SUPPORT_TICKET" | "NPS_SURVEY" | "APP_STORE_REVIEW";
let A: World, B: World;
const NOW = new Date("2026-03-15T10:00:00Z");
const ago = (d: number) => new Date(Date.UTC(2026, 2, 15) - d * 86_400_000 + 12 * 3_600_000);
const ctxOf = (w: World): AuthContext => ({ userId: w.analyst.id, workspaceId: w.ws.id, role: "ANALYST", name: "t", email: "t" });
const q = (o: object = {}) => analyticsQuerySchema.parse(o);
let n = 0;

async function mk(
  ws: string,
  o: { theme?: string; sentiment: Sentiment; days: number; area?: string; channel?: Channel; label?: string; at?: Date },
) {
  const content = `Insight fixture item ${++n}`;
  const channel = o.channel ?? "SUPPORT_TICKET";
  const submittedAt = o.at ?? ago(o.days);
  const f = await testPrisma.feedback.create({
    data: {
      workspaceId: ws,
      content,
      channel,
      customerLabel: o.label ?? null,
      sentiment: o.sentiment,
      featureArea: o.area ?? null,
      submittedAt,
      contentHash: feedbackHash(content, channel, o.label ?? "", submittedAt),
      classificationStatus: o.sentiment ? "CLASSIFIED" : "PENDING",
    },
  });
  if (o.theme) {
    const t = await testPrisma.theme.upsert({
      where: { workspaceId_name: { workspaceId: ws, name: o.theme } },
      create: { workspaceId: ws, name: o.theme },
      update: {},
    });
    await testPrisma.feedbackTheme.create({ data: { workspaceId: ws, feedbackId: f.id, themeId: t.id } });
  }
}

/** Hand-calculated: see the comments for what each group is meant to trigger. */
async function seed(ws: string) {
  // Billing: 6 negatives now vs 1 before -> SPIKE. Three belong to "Acme Co" -> a customer AT RISK.
  for (const d of [1, 2, 3, 4, 5, 6])
    await mk(ws, { theme: "Billing", sentiment: "NEGATIVE", days: d, area: "Billing", label: d <= 3 ? "Acme Co" : undefined });
  await mk(ws, { theme: "Billing", sentiment: "NEGATIVE", days: 40, area: "Billing" });
  // Onboarding: 2 positives, none before -> NEW theme, but only 2 mentions so not a spike
  for (const d of [2, 3]) await mk(ws, { theme: "Onboarding", sentiment: "POSITIVE", days: d, area: "Onboarding", channel: "NPS_SURVEY" });
  // Notifications: 1 now vs 4 before -> EASING
  await mk(ws, { theme: "Notifications", sentiment: "NEGATIVE", days: 5, area: "Notifications", channel: "APP_STORE_REVIEW" });
  for (const d of [36, 37, 38, 39])
    await mk(ws, { theme: "Notifications", sentiment: "NEGATIVE", days: d, area: "Notifications", channel: "APP_STORE_REVIEW" });
  // Search: 3 now (2 negative) vs 3 before -> unchanged, so no theme insight (control)
  await mk(ws, { theme: "Search", sentiment: "NEGATIVE", days: 3, area: "Search", channel: "NPS_SURVEY" });
  await mk(ws, { theme: "Search", sentiment: "NEGATIVE", days: 4, area: "Search", channel: "NPS_SURVEY" });
  await mk(ws, { theme: "Search", sentiment: "NEUTRAL", days: 5, area: "Search", channel: "NPS_SURVEY" });
  await mk(ws, { theme: "Search", sentiment: "NEGATIVE", days: 41, area: "Search", channel: "NPS_SURVEY" });
  for (const d of [42, 43]) await mk(ws, { theme: "Search", sentiment: "NEUTRAL", days: d, area: "Search", channel: "NPS_SURVEY" });
  // previous period: two positives with no theme
  for (const d of [45, 46]) await mk(ws, { sentiment: "POSITIVE", days: d, area: "General" });
  // two items still waiting for the AI -> BACKLOG
  for (let i = 0; i < 2; i++) await mk(ws, { sentiment: null, days: 1 });
}

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  asUser(null);
  await seed(A.ws.id);
  for (let i = 0; i < 12; i++)
    await mk(B.ws.id, { theme: "Globex-only theme", sentiment: "NEGATIVE", days: 1 + (i % 6), area: "Globex area" });
});

describe("priorityScore (the documented formula)", () => {
  it.each([
    [6, 5, 1, 24], // 6 x (1 + min(3, 5/1)) = 24
    [4, 1, 2, 6], // 4 x (1 + 0.5)
    [2, 0, 3, 2], // unchanged: no growth
    [5, -3, 4, 5], // falling: growth is never negative
    [3, 2, 0, 9], // previous 0 counts as 1, so growth is 2/1 = 2 and the multiplier x3
    [3, 5, 0, 12], // growth 5 is capped at 3, so the multiplier tops out at x4
    [0, 9, 1, 0],
  ])("%i negative, change %i, previous %i → %d", (neg, change, prev, expected) => expect(priorityScore(neg, change, prev)).toBe(expected));
});

describe("insights (hand-calculated)", () => {
  it("finds exactly the expected findings, in severity order, with precise wording", async () => {
    const { insights, period } = await getInsights(ctxOf(A), q(), NOW);
    expect(period.days).toBe(30);
    expect(insights.map((i) => i.kind)).toEqual([
      "spike",
      "at_risk_customers",
      "sentiment_shift",
      "new_theme",
      "hotspot_area",
      "improving",
      "channel_hotspot",
      "backlog",
    ]);
    const by = Object.fromEntries(insights.map((i) => [i.kind, i]));
    expect(by.spike).toMatchObject({
      severity: "high",
      title: "Spike in Billing",
      detail: "6 mentions in the last 30 days, up from 1 (+5).",
    });
    expect(by.at_risk_customers).toMatchObject({ severity: "high", title: "1 customer at risk", href: "/customers" });
    expect(by.at_risk_customers.detail).toContain("Acme Co (3)");
    expect(by.sentiment_shift).toMatchObject({
      severity: "medium",
      title: "Negative feedback rose 15 points",
      detail: "Now 75% of classified feedback, from 60% in the previous 30 days.",
    });
    expect(by.new_theme).toMatchObject({
      severity: "medium",
      title: "New theme: Onboarding",
      detail: "2 mentions and none in the previous 30 days.",
    });
    expect(by.hotspot_area).toMatchObject({
      title: "Billing has the most negative feedback",
      detail: "6 of 6 items about Billing are negative.",
    });
    expect(by.improving).toMatchObject({
      severity: "good",
      title: "Easing: Notifications",
      detail: "1 mention, down from 4 in the previous 30 days.",
    });
    expect(by.channel_hotspot).toMatchObject({
      severity: "info",
      title: "Most negative feedback arrives via support ticket",
      detail: "6 of 9 negative items (67%).",
    });
    expect(by.backlog).toMatchObject({ title: "2 items waiting for AI classification" });
  });

  it("lists the three biggest spikes and summarises the rest, so a quarter where everything rises stays readable", async () => {
    // five more themes, each rising: 3 now vs 0 before (+3), 4 vs 1 (+3), 5 vs 2 (+3)... all spikes
    const rising: [string, number, number][] = [
      ["Alpha", 8, 1],
      ["Beta", 7, 1],
      ["Gamma", 5, 0],
      ["Delta", 4, 0],
      ["Epsilon", 3, 0],
    ];
    for (const [theme, now, before] of rising) {
      for (let i = 0; i < now; i++) await mk(A.ws.id, { theme, sentiment: "NEGATIVE", days: 1 + (i % 20), area: theme });
      for (let i = 0; i < before; i++) await mk(A.ws.id, { theme, sentiment: "NEGATIVE", days: 35 + i, area: theme });
    }
    const { insights } = await getInsights(ctxOf(A), q(), NOW);
    const spikes = insights.filter((i) => i.kind === "spike");
    // Billing (+5), Alpha (+7), Beta (+6), Gamma (+5), Delta (+4), Epsilon (+3): biggest three are Alpha, Beta, then Billing/Gamma (+5, more mentions first = Billing 6 > Gamma 5)
    expect(spikes.slice(0, 3).map((s) => s.title)).toEqual(["Spike in Alpha", "Spike in Beta", "Spike in Billing"]);
    expect(spikes[3]).toMatchObject({ title: "3 more themes also spiking", detail: "Gamma, Delta, Epsilon." });
    expect(spikes).toHaveLength(4);
  });

  it("does NOT raise findings the data does not support (controls)", async () => {
    const kinds = (await getInsights(ctxOf(A), q(), NOW)).insights.map((i) => i.title);
    expect(kinds.some((t) => /Search/.test(t))).toBe(false); // unchanged theme
    expect(kinds.some((t) => /volume/i.test(t))).toBe(false); // +40% is below the 50% threshold
    expect(kinds.some((t) => /Spike in Onboarding/.test(t))).toBe(false); // only 2 mentions
  });

  it("ranks 'what to fix first' with the documented formula and explains each entry", async () => {
    const { priorities } = await getInsights(ctxOf(A), q(), NOW);
    expect(priorities.map((p) => [p.rank, p.name, p.score])).toEqual([
      [1, "Billing", 24],
      [2, "Search", 2],
      [3, "Notifications", 1],
    ]);
    expect(priorities[0]).toMatchObject({ negative: 6, count: 6, previousCount: 1, change: 5 });
    expect(priorities[0].why).toBe("6 of 6 mentions negative; up 5 on the previous period.");
    expect(priorities[1].why).toBe("2 of 3 mentions negative; unchanged on the previous period.");
    expect(priorities[2].why).toBe("1 of 1 mentions negative; down 3 on the previous period.");
    expect(priorities.find((p) => p.name === "Onboarding")).toBeUndefined(); // no negative mentions
  });

  it("respects the channel filter", async () => {
    const r = await getInsights(ctxOf(A), q({ channel: "NPS_SURVEY" }), NOW);
    expect(r.insights.some((i) => i.kind === "spike")).toBe(false); // every Billing item came through support
    expect(r.priorities[0].name).toBe("Search");
  });

  it("is isolated: another workspace's data never leaks in, and each workspace sees its own story", async () => {
    const mine = await getInsights(ctxOf(A), q(), NOW);
    expect(JSON.stringify(mine)).not.toMatch(/Globex/);
    const theirs = await getInsights(ctxOf(B), q(), NOW);
    expect(theirs.priorities.map((p) => p.name)).toEqual(["Globex-only theme"]);
    expect(JSON.stringify(theirs)).not.toMatch(/Billing|Acme/);
  });

  it("an empty or low-volume workspace gets no invented findings", async () => {
    const C = await makeWorkspace("Initech");
    const empty = await getInsights(ctxOf(C), q(), NOW);
    expect(empty).toMatchObject({ insights: [], priorities: [] });
    for (let i = 0; i < 4; i++) await mk(C.ws.id, { theme: "Tiny", sentiment: "NEGATIVE", days: 1 + i });
    const small = await getInsights(ctxOf(C), q(), NOW);
    expect(small.insights.some((i) => i.kind === "sentiment_shift" || i.kind === "volume_change")).toBe(false); // too little data to call a trend
  });
});

describe("insights API", () => {
  const get = (qs = "") => insightsRoute.GET(jsonReq("GET", undefined, `http://localhost/api/insights${qs}`));
  it("is readable by every signed-in role, closed when signed out, and validates its query", async () => {
    expect((await get()).status).toBe(401);
    for (const u of [A.viewer, A.analyst, A.admin]) {
      asUser(u.id);
      expect((await get()).status).toBe(200);
    }
    asUser(A.viewer.id);
    for (const bad of ["?range=1y", "?from=2026-03-01", "?channel=FAX"]) expect((await get(bad)).status, bad).toBe(400);
  });
  it("returns only the caller's workspace (the route uses the real date, so this data is dated relative to now)", async () => {
    const recent = (i: number) => new Date(Date.now() - (i + 1) * 3_600_000);
    for (let i = 0; i < 5; i++) await mk(A.ws.id, { theme: "Acme-live", sentiment: "NEGATIVE", days: 0, at: recent(i) });
    for (let i = 0; i < 3; i++) await mk(B.ws.id, { theme: "Globex-live", sentiment: "NEGATIVE", days: 0, at: recent(i) });
    asUser(B.admin.id);
    const body = await (await get("?range=7d")).json();
    expect(body.data.priorities.map((p: { name: string }) => p.name)).toEqual(["Globex-live"]);
    expect(JSON.stringify(body)).not.toMatch(/Acme|Billing/);
    asUser(A.admin.id);
    expect((await (await get("?range=7d")).json()).data.priorities.map((p: { name: string }) => p.name)).toEqual(["Acme-live"]);
  });
});
