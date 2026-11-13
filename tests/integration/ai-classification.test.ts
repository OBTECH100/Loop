import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { goodClassification, mockRuntime, scriptedLlm } from "../helpers/ai";
import { AIProviderError } from "@/lib/ai/errors";
import { resetAIRuntimeCache, setAIRuntimeForTests } from "@/lib/ai";
import { MockJsonLlm } from "@/lib/ai/mock";
import { ApiError } from "@/lib/errors";
import { MAX_ATTEMPTS, classifyOne, classifyPending } from "@/services/classification.service";
import * as classifyOneRoute from "@/app/api/feedback/[id]/classify/route";
import * as classifyBatchRoute from "@/app/api/ai/classify/route";
import * as feedbackRoute from "@/app/api/feedback/route";
import * as cronRoute from "@/app/api/cron/classify/route";
import * as statusRoute from "@/app/api/ai/status/route";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const row = (id: string) => testPrisma.feedback.findUniqueOrThrow({ where: { id } });
const badKey = () => new AIProviderError("The AI provider returned HTTP 401. Check the API key.", false, 401);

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

describe("classification pipeline", () => {
  it("stores sentiment, score, feature area, explanation, an embedding and workspace-scoped themes", async () => {
    const f = await makeFeedback(A.ws.id, "We were charged twice and support never replied to our ticket");
    expect(await classifyOne(A.ws.id, f.id)).toMatchObject({ outcome: "classified" });
    const r = await row(f.id);
    expect(r).toMatchObject({
      sentiment: "NEGATIVE",
      classificationStatus: "CLASSIFIED",
      classificationAttempts: 1,
      classificationError: null,
      featureArea: "Billing",
    });
    expect(r.sentimentScore).toBeLessThan(0);
    expect(r.classifiedAt).not.toBeNull();
    const emb = await testPrisma.$queryRaw<
      { model: string; workspaceId: string }[]
    >`SELECT model, "workspaceId" FROM "Embedding" WHERE "feedbackId" = ${f.id}`;
    expect(emb).toEqual([{ model: "mock-hash-1536-v2", workspaceId: A.ws.id }]);
    const themes = await testPrisma.feedbackTheme.findMany({ where: { feedbackId: f.id }, include: { theme: true } });
    expect(themes.map((t) => t.theme.name)).toEqual(expect.arrayContaining(["Billing issues"]));
    expect(themes.every((t) => t.workspaceId === A.ws.id && t.theme.workspaceId === A.ws.id)).toBe(true);
  });

  it("saves NOTHING when the model's answer fails validation (no half-written data)", async () => {
    setAIRuntimeForTests(mockRuntime({ llm: scriptedLlm(() => goodClassification({ sentiment: "GREAT" })).llm }));
    const f = await makeFeedback(A.ws.id, "Some feedback that will be mis-labelled");
    const res = await classifyOne(A.ws.id, f.id);
    expect(res).toMatchObject({ outcome: "failed" });
    expect(res.error).toMatch(/required format.*sentiment/);
    const r = await row(f.id);
    expect(r).toMatchObject({ sentiment: null, sentimentScore: null, classificationStatus: "FAILED", classificationAttempts: 1 });
    expect(await testPrisma.feedbackTheme.count()).toBe(0);
    expect(await testPrisma.theme.count()).toBe(0);
    expect(await testPrisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Embedding"`).toEqual([{ n: 0 }]);
  });

  it("rejects out-of-range scores, non-JSON-shaped output and prompt-injected extra shapes", async () => {
    for (const bad of [
      goodClassification({ sentimentScore: 7 }),
      "I cannot comply",
      null,
      { sentiment: "POSITIVE" },
      goodClassification({ themes: "Billing" }),
    ]) {
      setAIRuntimeForTests(mockRuntime({ llm: scriptedLlm(() => bad).llm }));
      const f = await makeFeedback(A.ws.id, `Feedback for bad output ${JSON.stringify(bad)}`);
      expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("failed");
      expect((await row(f.id)).sentiment).toBeNull();
    }
  });

  it("records provider failures, retries across runs, and parks the item in NEEDS_REVIEW after the limit", async () => {
    const { llm, calls } = scriptedLlm(() => {
      throw badKey();
    });
    setAIRuntimeForTests(mockRuntime({ llm }));
    const f = await makeFeedback(A.ws.id, "This will keep failing at the provider");
    const first = await classifyOne(A.ws.id, f.id);
    expect(first).toMatchObject({ outcome: "failed", error: expect.stringContaining("API key") });
    expect((await row(f.id)).classificationError).toContain("HTTP 401");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("failed");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("needs_review");
    expect(await row(f.id)).toMatchObject({ classificationStatus: "NEEDS_REVIEW", classificationAttempts: MAX_ATTEMPTS });
    expect(calls).toHaveLength(3); // permanent errors are not retried within a run
    // the queue now ignores it, and a further run does not call the provider
    expect(await classifyPending(A.ws.id)).toMatchObject({ processed: 0, remaining: 0 });
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("skipped");
    expect(calls).toHaveLength(3);
  });

  it("retries transient provider errors inside one run and still succeeds on the first attempt", async () => {
    const inner = new MockJsonLlm();
    const { llm, calls } = scriptedLlm((req, n) => {
      if (n < 3) throw new AIProviderError("rate limited", true, 429);
      return inner.completeJson(req);
    });
    setAIRuntimeForTests(mockRuntime({ llm }));
    const f = await makeFeedback(A.ws.id, "Love the new dashboard, the team was helpful");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("classified");
    expect(calls).toHaveLength(3);
    expect((await row(f.id)).classificationAttempts).toBe(1);
  }, 15_000);

  it("manual reclassification resets the counter, rescues NEEDS_REVIEW items and replaces old themes", async () => {
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw badKey();
        }).llm,
      }),
    );
    const f = await makeFeedback(A.ws.id, "We were charged twice on the last invoice");
    for (let i = 0; i < MAX_ATTEMPTS; i++) await classifyOne(A.ws.id, f.id);
    expect((await row(f.id)).classificationStatus).toBe("NEEDS_REVIEW");

    setAIRuntimeForTests(mockRuntime({ llm: scriptedLlm(() => goodClassification({ themes: ["Old theme"] })).llm }));
    asUser(A.analyst.id);
    const ok1 = await json(await classifyOneRoute.POST(jsonReq("POST"), params(f.id)));
    expect(ok1.status).toBe(200);
    expect(ok1.body.data.result.outcome).toBe("classified");
    expect(ok1.body.data.feedback.classificationStatus).toBe("CLASSIFIED");
    expect(await row(f.id)).toMatchObject({ classificationAttempts: 1, classificationError: null });

    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => goodClassification({ sentiment: "POSITIVE", sentimentScore: 0.6, themes: ["New theme"] })).llm,
      }),
    );
    await classifyOneRoute.POST(jsonReq("POST"), params(f.id));
    expect((await row(f.id)).sentiment).toBe("POSITIVE");
    const names = (await testPrisma.feedbackTheme.findMany({ where: { feedbackId: f.id }, include: { theme: true } })).map(
      (t) => t.theme.name,
    );
    expect(names).toEqual(["New theme"]);
  });

  it("two workers racing for the same item call the model once", async () => {
    const inner = new MockJsonLlm();
    const { llm, calls } = scriptedLlm(async (req) => {
      await new Promise((r) => setTimeout(r, 150));
      return inner.completeJson(req);
    });
    setAIRuntimeForTests(mockRuntime({ llm }));
    const f = await makeFeedback(A.ws.id, "The export crashes whenever I click download");
    const outcomes = (await Promise.all([classifyOne(A.ws.id, f.id), classifyOne(A.ws.id, f.id)])).map((r) => r.outcome).sort();
    expect(outcomes).toEqual(["classified", "skipped"]);
    expect(calls).toHaveLength(1);
  });
});

describe("queue, permissions and isolation", () => {
  it("classifyPending processes oldest first, honours the limit and reports the backlog", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await makeFeedback(A.ws.id, `Queue item number ${i} about exports crashing`)).id);
    const res = await classifyPending(A.ws.id, 3);
    expect(res).toMatchObject({ processed: 3, classified: 3, failed: 0, remaining: 2 });
    const done = await testPrisma.feedback.findMany({
      where: { workspaceId: A.ws.id, classificationStatus: "CLASSIFIED" },
      select: { id: true },
    });
    expect(done.map((d) => d.id).sort()).toEqual(ids.slice(0, 3).sort());
  });

  it("batch endpoint: analysts run it, viewers get 403, invalid limits 400, another workspace is untouched", async () => {
    await makeFeedback(A.ws.id, "Acme pending item about billing");
    const b = await makeFeedback(B.ws.id, "Globex pending item about billing");
    asUser(A.viewer.id);
    expect((await classifyBatchRoute.POST(jsonReq("POST", {}))).status).toBe(403);
    asUser(A.analyst.id);
    expect((await classifyBatchRoute.POST(jsonReq("POST", { limit: 100 }))).status).toBe(400);
    const ok1 = await json(await classifyBatchRoute.POST(new Request("http://localhost/api/ai/classify", { method: "POST" })));
    expect(ok1.status).toBe(200);
    expect(ok1.body.data.classified).toBe(1);
    expect((await row(b.id)).classificationStatus).toBe("PENDING");
    asUser(null);
    expect((await classifyBatchRoute.POST(jsonReq("POST", {}))).status).toBe(401);
  });

  it("cannot classify another workspace's record by id (404), and viewers cannot reclassify (403)", async () => {
    const a = await makeFeedback(A.ws.id, "Acme private feedback about billing");
    await expect(classifyOne(B.ws.id, a.id)).rejects.toBeInstanceOf(ApiError);
    asUser(B.admin.id);
    expect((await classifyOneRoute.POST(jsonReq("POST"), params(a.id))).status).toBe(404);
    asUser(A.viewer.id);
    expect((await classifyOneRoute.POST(jsonReq("POST"), params(a.id))).status).toBe(403);
    expect((await row(a.id)).classificationStatus).toBe("PENDING");
  });

  it("the same text in two workspaces creates separate themes and never links across tenants", async () => {
    const a = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    const b = await makeFeedback(B.ws.id, "The PDF export crashes every time we try");
    await classifyOne(A.ws.id, a.id);
    await classifyOne(B.ws.id, b.id);
    const themes = await testPrisma.theme.findMany({ where: { name: "Export problems" } });
    expect(themes.map((t) => t.workspaceId).sort()).toEqual([A.ws.id, B.ws.id].sort());
    const links = await testPrisma.feedbackTheme.findMany({ where: { feedbackId: b.id }, include: { theme: true } });
    expect(links.every((l) => l.theme.workspaceId === B.ws.id)).toBe(true);
  });

  it("creating feedback classifies it inline; a failing provider never blocks saving; a missing provider leaves it queued", async () => {
    asUser(A.analyst.id);
    const good = await json(
      await feedbackRoute.POST(jsonReq("POST", { content: "Love the new reports, the team was helpful", channel: "NPS_SURVEY" })),
    );
    expect(good.status).toBe(201);
    expect(good.body.data).toMatchObject({ classificationStatus: "CLASSIFIED", sentiment: "POSITIVE" });

    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw badKey();
        }).llm,
      }),
    );
    const failing = await json(
      await feedbackRoute.POST(jsonReq("POST", { content: "This one hits a failing provider", channel: "NPS_SURVEY" })),
    );
    expect(failing.status).toBe(201);
    expect(failing.body.data.classificationStatus).toBe("FAILED");

    setAIRuntimeForTests(null);
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "");
    resetAIRuntimeCache();
    const unconfigured = await json(
      await feedbackRoute.POST(jsonReq("POST", { content: "No provider is configured right now", channel: "NPS_SURVEY" })),
    );
    expect(unconfigured.status).toBe(201);
    expect(unconfigured.body.data).toMatchObject({ classificationStatus: "PENDING" });
    expect((await testPrisma.feedback.findUniqueOrThrow({ where: { id: unconfigured.body.data.id } })).classificationAttempts).toBe(0); // no attempt consumed
  });

  it("explicit classification endpoints answer 503 (not 500) when the provider is not configured", async () => {
    setAIRuntimeForTests(null);
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    resetAIRuntimeCache();
    asUser(A.analyst.id);
    const res = await json(await classifyBatchRoute.POST(jsonReq("POST", {})));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("AI_NOT_CONFIGURED");
  });
});

describe("scheduler and status", () => {
  const call = (auth?: string) =>
    cronRoute.GET(new Request("http://localhost/api/cron/classify", { headers: auth ? { authorization: auth } : {} }));
  const SECRET = "cron-secret-0123456789";

  it("is disabled (503) without CRON_SECRET and rejects wrong credentials (401)", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong-secret-0123456789")).status).toBe(401);
    expect((await call(SECRET)).status).toBe(401);
  });

  it("with the right secret, drains the queue for every workspace and backfills embeddings", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    const a = await makeFeedback(A.ws.id, "Acme: charged twice this month");
    const b = await makeFeedback(B.ws.id, "Globex: the onboarding was easy and smooth");
    const res = await json(await call(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(res.body.data.workspaces).toBe(2);
    expect((await row(a.id)).classificationStatus).toBe("CLASSIFIED");
    expect((await row(b.id)).sentiment).toBe("POSITIVE");
  });

  it("status endpoint reports the active provider, queue and unindexed counts to any signed-in role", async () => {
    await makeFeedback(A.ws.id, "Waiting in the queue about billing");
    asUser(A.viewer.id);
    const res = await json(await statusRoute.GET(jsonReq("GET")));
    expect(res.body.data.ai).toMatchObject({ configured: true, provider: "mock", live: false });
    expect(res.body.data.queue).toEqual({ pending: 1, needsReview: 0 });
    expect(res.body.data.unindexed).toBe(1);
    asUser(null);
    expect((await statusRoute.GET(jsonReq("GET"))).status).toBe(401);
  });
});
