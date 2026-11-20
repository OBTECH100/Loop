import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { mockRuntime, countingLlm } from "../helpers/ai";
import { setAIRuntimeForTests } from "@/lib/ai";
import { clear, clientIp, enforce, hit, peek, pruneRateLimits, type Rule } from "@/lib/rate-limit";
import { RateLimitError } from "@/lib/errors";
import * as rules from "@/lib/rate-limit-rules";
import * as askRoute from "@/app/api/ai/ask/route";
import * as classifyBatchRoute from "@/app/api/ai/classify/route";
import * as clusterRoute from "@/app/api/ai/cluster/route";
import * as embeddingsRoute from "@/app/api/ai/embeddings/route";
import * as reportsRoute from "@/app/api/reports/route";
import * as registerRoute from "@/app/api/auth/register/route";
import * as feedbackRoute from "@/app/api/feedback/route";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const RULE: Rule = { name: "test-rule", limit: 3, windowSeconds: 60 };
const json = async (res: Response) => ({ status: res.status, body: await res.json(), headers: res.headers });

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  setAIRuntimeForTests(mockRuntime());
  asUser(null);
});
afterEach(() => setAIRuntimeForTests(null));

describe("the limiter", () => {
  const T0 = new Date("2026-03-15T10:00:10Z"); // 10 s into a 60 s window

  it("allows exactly `limit` events per window, then blocks, and reports remaining and retry-after", async () => {
    const seen = [];
    for (let i = 0; i < 5; i++) seen.push(await hit(RULE, "alice", T0));
    expect(seen.map((v) => v.allowed)).toEqual([true, true, true, false, false]);
    expect(seen.map((v) => v.remaining)).toEqual([2, 1, 0, 0, 0]);
    expect(seen[3]).toMatchObject({ count: 4, limit: 3, retryAfterSeconds: 50 }); // window ends at :00 of the next minute
  });

  it("starts fresh in the next window", async () => {
    for (let i = 0; i < 4; i++) await hit(RULE, "alice", T0);
    expect((await hit(RULE, "alice", T0)).allowed).toBe(false);
    const later = new Date(T0.getTime() + 60_000);
    expect(await hit(RULE, "alice", later)).toMatchObject({ allowed: true, count: 1 });
  });

  it("keeps subjects and rules independent", async () => {
    for (let i = 0; i < 4; i++) await hit(RULE, "alice", T0);
    expect((await hit(RULE, "bob", T0)).allowed).toBe(true);
    expect((await hit({ ...RULE, name: "other-rule" }, "alice", T0)).allowed).toBe(true);
  });

  it("is atomic: 30 simultaneous events against a limit of 10 allow exactly 10", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, () => hit({ ...RULE, limit: 10 }, "burst", T0)));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
    expect(Math.max(...results.map((r) => r.count))).toBe(30); // nothing lost
    expect(await testPrisma.rateLimit.count()).toBe(1);
  });

  it("stores only hashed keys, never an email address or an IP", async () => {
    await hit(RULE, "alice@example.com|203.0.113.7", T0);
    const keys = (await testPrisma.rateLimit.findMany()).map((r) => r.key);
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^test-rule:[0-9a-f]{32}$/);
    expect(keys[0]).not.toMatch(/alice|example|203/);
  });

  it("peek never counts; clear forgets a subject; blocked means the limit has been reached", async () => {
    expect((await peek(RULE, "carol", T0)).count).toBe(0);
    await hit(RULE, "carol", T0);
    await hit(RULE, "carol", T0);
    expect(await peek(RULE, "carol", T0)).toMatchObject({ count: 2, blocked: false });
    await hit(RULE, "carol", T0);
    expect(await peek(RULE, "carol", T0)).toMatchObject({ count: 3, blocked: true });
    expect((await peek(RULE, "carol", T0)).count).toBe(3); // still 3: peeking did not count
    await clear(RULE, "carol");
    expect(await peek(RULE, "carol", T0)).toMatchObject({ count: 0, blocked: false });
  });

  it("prunes only windows that ended more than a day ago", async () => {
    const now = new Date("2026-03-15T10:00:00Z");
    await hit(RULE, "old", new Date(now.getTime() - 3 * 86_400_000));
    await hit(RULE, "recent", new Date(now.getTime() - 3_600_000));
    expect(await pruneRateLimits(now)).toBe(1);
    expect(await testPrisma.rateLimit.count()).toBe(1);
  });

  it("enforce throws a 429 carrying retry-after", async () => {
    for (let i = 0; i < 3; i++) await enforce({ ...RULE, name: "enf" }, "dave");
    await expect(enforce({ ...RULE, name: "enf" }, "dave")).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    await expect(enforce({ ...RULE, name: "enf" }, "dave")).rejects.toBeInstanceOf(RateLimitError);
  });

  it("reads the client address from the forwarding headers, or says unknown", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("API limits", () => {
  const post = (route: { POST: (r: Request) => Promise<Response> }, body: unknown = {}) => route.POST(jsonReq("POST", body));

  it("Ask LOOP: the 21st question in 10 minutes gets a 429 with Retry-After, other users are unaffected, and the model is never called for rejected requests", async () => {
    const { llm, calls } = countingLlm();
    setAIRuntimeForTests(mockRuntime({ llm }));
    asUser(A.analyst.id);
    for (let i = 0; i < rules.ASK.limit; i++) expect((await post(askRoute, { question: "Why does the export crash?" })).status).toBe(200);
    const blocked = await json(await post(askRoute, { question: "Why does the export crash?" }));
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(Number(blocked.headers.get("retry-after"))).toBeLessThanOrEqual(600);
    expect(calls).toHaveLength(0); // nothing indexed, and the 429 never reached the AI
    asUser(A.viewer.id); // same workspace, different user
    expect((await post(askRoute, { question: "Why does the export crash?" })).status).toBe(200);
  });

  it("the limit applies before expensive work: bad or empty report requests count too, and no 11th report is ever created", async () => {
    asUser(A.analyst.id);
    for (let i = 0; i < rules.REPORT_CREATE.limit; i++) expect((await post(reportsRoute, { range: "1y" })).status).toBe(400);
    expect((await post(reportsRoute, {})).status).toBe(429);
    expect(await testPrisma.report.count()).toBe(0);
  });

  it.each([
    ["classify batch", classifyBatchRoute, rules.CLASSIFY_BATCH],
    ["cluster", clusterRoute, rules.CLUSTER],
    ["embeddings backfill", embeddingsRoute, rules.EMBEDDINGS],
  ])("%s: allowed up to its limit, then 429", async (_name, route, rule) => {
    asUser(A.analyst.id);
    for (let i = 0; i < rule.limit; i++) expect((await post(route as never)).status, `call ${i + 1}`).toBe(200);
    expect((await post(route as never)).status).toBe(429);
  });

  it("authentication and permission checks come first: signed-out gets 401 and viewers get 403, and neither consumes the limit", async () => {
    for (let i = 0; i < 40; i++) expect((await post(clusterRoute)).status).toBe(401);
    asUser(A.viewer.id);
    for (let i = 0; i < 40; i++) expect((await post(clusterRoute)).status).toBe(403);
    asUser(A.analyst.id);
    expect((await post(clusterRoute)).status).toBe(200); // the analyst's own budget is untouched
  });

  it("limits are per user, so one user's heavy use cannot block a colleague in another workspace", async () => {
    asUser(A.analyst.id);
    for (let i = 0; i <= rules.CLUSTER.limit; i++) await post(clusterRoute);
    expect((await post(clusterRoute)).status).toBe(429);
    asUser(B.analyst.id);
    expect((await post(clusterRoute)).status).toBe(200);
  });

  it("registration is limited per address (5 per hour), before any hashing or database writes", async () => {
    const reg = (ip: string) =>
      registerRoute.POST(
        new Request("http://localhost/api/auth/register", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": ip },
          body: JSON.stringify({ name: "x" }),
        }),
      );
    for (let i = 0; i < rules.REGISTER_IP.limit; i++) expect((await reg("203.0.113.9")).status).toBe(400); // invalid payload, still counted
    const blocked = await reg("203.0.113.9");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect((await reg("198.51.100.4")).status).toBe(400); // a different address is not affected
    expect(await testPrisma.user.count()).toBe(6); // only the six fixture users: nothing was created by the rejected requests
  });

  it("over the inline-classification budget a manually added item is still SAVED, just left in the queue", async () => {
    asUser(A.analyst.id);
    for (let i = 0; i < rules.INLINE_CLASSIFY.limit; i++) await hit(rules.INLINE_CLASSIFY, A.analyst.id);
    const res = await json(
      await feedbackRoute.POST(jsonReq("POST", { content: "The export crashes every single time", channel: "SUPPORT_TICKET" })),
    );
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ classificationStatus: "PENDING", sentiment: null });
    expect(await testPrisma.feedback.count({ where: { workspaceId: A.ws.id } })).toBe(1);
  });
});
