import { beforeEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { feedbackHash } from "@/lib/server-utils";
import { customersQuerySchema } from "@/lib/validations/customers";
import { listCustomers } from "@/services/customer.service";
import * as customersRoute from "@/app/api/customers/route";
import type { AuthContext } from "@/lib/session";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const NOW = new Date("2026-03-15T10:00:00Z");
const ago = (days: number) => new Date(Date.UTC(2026, 2, 15) - days * 86_400_000 + 12 * 3_600_000);
const ctxOf = (w: World): AuthContext => ({ userId: w.analyst.id, workspaceId: w.ws.id, role: "ANALYST", name: "t", email: "t" });
const q = (o: object = {}) => customersQuerySchema.parse(o);
let n = 0;

async function mk(
  ws: string,
  label: string | null,
  sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null,
  days: number,
  channel: "SUPPORT_TICKET" | "NPS_SURVEY" = "SUPPORT_TICKET",
) {
  const content = `Customer feedback sample ${++n}`;
  const submittedAt = ago(days);
  return testPrisma.feedback.create({
    data: {
      workspaceId: ws,
      content,
      channel,
      customerLabel: label,
      sentiment,
      submittedAt,
      contentHash: feedbackHash(content, channel, label ?? "", submittedAt),
      classificationStatus: sentiment ? "CLASSIFIED" : "PENDING",
    },
  });
}

async function seed(ws: string) {
  // Acme Co: three recent negatives (labels differ only in case) and one old positive → AT RISK
  await mk(ws, "Acme Co", "NEGATIVE", 2);
  await mk(ws, "ACME CO", "NEGATIVE", 5, "NPS_SURVEY");
  await mk(ws, "acme co", "NEGATIVE", 9);
  await mk(ws, "Acme Co", "POSITIVE", 60);
  // Bolt Ltd: one recent negative, two positives → WATCH
  await mk(ws, "Bolt Ltd", "NEGATIVE", 5);
  await mk(ws, "Bolt Ltd", "POSITIVE", 3);
  await mk(ws, "Bolt Ltd", "POSITIVE", 4);
  // Cora Inc: positives only → HAPPY
  await mk(ws, "Cora Inc", "POSITIVE", 1);
  await mk(ws, "Cora Inc", "POSITIVE", 8);
  // Dyno: only unclassified → UNKNOWN
  await mk(ws, "Dyno", null, 2);
  await mk(ws, "Dyno", null, 2);
  // a generic label with many negatives → UNKNOWN, flagged generic
  for (const d of [3, 4, 5, 6, 7]) await mk(ws, "iOS user", "NEGATIVE", d);
  // Zeta: a negative, but long ago → UNKNOWN (nothing recent)
  await mk(ws, "Zeta", "NEGATIVE", 60);
  // Mixed Co: 2 negative vs 3 positive recently → WATCH (negatives do not outnumber positives)
  await mk(ws, "Mixed Co", "NEGATIVE", 1);
  await mk(ws, "Mixed Co", "NEGATIVE", 2);
  for (const d of [3, 4, 5]) await mk(ws, "Mixed Co", "POSITIVE", d);
  // feedback with no usable customer is ignored
  await mk(ws, null, "NEGATIVE", 1);
  await mk(ws, "   ", "NEGATIVE", 1);
}

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  asUser(null);
  await seed(A.ws.id);
  for (let i = 0; i < 10; i++) await mk(B.ws.id, "Acme Co", "NEGATIVE", 1 + (i % 5)); // same name, different workspace
});

describe("customers (hand-calculated)", () => {
  it("groups case-insensitively and counts correctly", async () => {
    const { items, summary, total } = await listCustomers(ctxOf(A), q({ pageSize: 100 }), NOW);
    expect(total).toBe(7);
    const by = Object.fromEntries(items.map((c) => [c.name, c]));
    expect(by["Acme Co"]).toMatchObject({
      total: 4,
      negative: 3,
      positive: 1,
      neutral: 0,
      unclassified: 0,
      channels: 2,
      recentTotal: 3,
      recentNegative: 3,
      recentPositive: 0,
      health: "at_risk",
      generic: false,
    });
    expect(by["Bolt Ltd"]).toMatchObject({ total: 3, recentNegative: 1, recentPositive: 2, health: "watch" });
    expect(by["Cora Inc"]).toMatchObject({ total: 2, health: "happy" });
    expect(by["Dyno"]).toMatchObject({ total: 2, unclassified: 2, recentTotal: 2, health: "unknown" });
    expect(by["iOS user"]).toMatchObject({ total: 5, negative: 5, health: "unknown", generic: true });
    expect(by["Zeta"]).toMatchObject({ total: 1, recentTotal: 0, health: "unknown" });
    expect(by["Mixed Co"]).toMatchObject({ total: 5, recentNegative: 2, recentPositive: 3, health: "watch" });
    expect(summary).toEqual({ customers: 7, atRisk: 1, watch: 2, happy: 1 });
    expect(by["Acme Co"].reason).toBe("3 negative items in the last 30 days.");
  });

  it("another workspace's customer with the same name does not leak in", async () => {
    const acme = (await listCustomers(ctxOf(A), q(), NOW)).items.find((c) => c.name === "Acme Co")!;
    expect(acme.total).toBe(4); // not 14
    const mine = await listCustomers(ctxOf(B), q(), NOW);
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]).toMatchObject({ name: "Acme Co", total: 10, health: "at_risk" });
  });

  it("sorts by risk, volume and recency, with stable tie-breaks", async () => {
    const names = async (sort: "risk" | "volume" | "recent") =>
      (await listCustomers(ctxOf(A), q({ sort, pageSize: 100 }), NOW)).items.map((c) => c.name);
    expect(await names("risk")).toEqual(["Acme Co", "Mixed Co", "Bolt Ltd", "iOS user", "Dyno", "Zeta", "Cora Inc"]);
    expect(await names("volume")).toEqual(["iOS user", "Mixed Co", "Acme Co", "Bolt Ltd", "Cora Inc", "Dyno", "Zeta"]);
    const recent = await names("recent");
    expect(recent[0]).toBe("Cora Inc");
    expect(recent.at(-1)).toBe("Zeta");
  });

  it("paginates and searches (a % or _ in the search is plain text, not a wildcard)", async () => {
    const page2 = await listCustomers(ctxOf(A), q({ pageSize: 3, page: 2 }), NOW);
    expect(page2).toMatchObject({ total: 7, totalPages: 3, page: 2 });
    expect(page2.items.map((c) => c.name)).toEqual(["iOS user", "Dyno", "Zeta"]);
    const co = await listCustomers(ctxOf(A), q({ q: "co" }), NOW);
    expect(co.items.map((c) => c.name).sort()).toEqual(["Acme Co", "Cora Inc", "Mixed Co"]);
    expect((await listCustomers(ctxOf(A), q({ q: "%" }), NOW)).total).toBe(0);
    expect((await listCustomers(ctxOf(A), q({ q: "_" }), NOW)).total).toBe(0);
    expect(co.summary.customers).toBe(3); // the summary describes the search result
  });
});

describe("customers API", () => {
  const get = (qs = "") => customersRoute.GET(jsonReq("GET", undefined, `http://localhost/api/customers${qs}`));

  it("is readable by every signed-in role, closed to signed-out users, and validates its query", async () => {
    expect((await get()).status).toBe(401);
    for (const u of [A.viewer, A.analyst, A.admin]) {
      asUser(u.id);
      expect((await get()).status).toBe(200);
    }
    asUser(A.viewer.id);
    for (const bad of ["?sort=bogus", "?pageSize=101", "?page=0", `?q=${"x".repeat(121)}`]) expect((await get(bad)).status, bad).toBe(400);
  });

  it("returns only the caller's workspace", async () => {
    asUser(B.admin.id);
    const body = await (await get()).json();
    expect(body.data.total).toBe(1);
    expect(JSON.stringify(body)).not.toMatch(/Bolt|Cora|Mixed/);
  });
});
