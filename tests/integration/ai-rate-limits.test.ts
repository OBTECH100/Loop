import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { goodClassification, mockRuntime, scriptedLlm } from "../helpers/ai";
import { AIProviderError } from "@/lib/ai/errors";
import { setAIRuntimeForTests } from "@/lib/ai";
import { MockJsonLlm } from "@/lib/ai/mock";
import { MAX_ATTEMPTS, classifyOne, classifyPending } from "@/services/classification.service";
import * as askRoute from "@/app/api/ai/ask/route";
import * as classifyBatchRoute from "@/app/api/ai/classify/route";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World;
const row = (id: string) => testPrisma.feedback.findUniqueOrThrow({ where: { id } });
// Not marked retryable here so the in-request retry loop does not slow the tests; the classifier reacts to the 429 status itself.
const quota = (retryAfterMs = 2000) => new AIProviderError("The AI provider returned HTTP 429: quota exceeded", false, 429, retryAfterMs);
const embeddingCount = async () => (await testPrisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Embedding"`)[0].n;

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  setAIRuntimeForTests(mockRuntime());
  asUser(null);
});
afterEach(() => setAIRuntimeForTests(null));

describe("a provider rate limit (HTTP 429) is not the item's fault", () => {
  it("hands the attempt back, leaves the item queued, saves nothing, and reports how long to wait", async () => {
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw quota(2000);
        }).llm,
      }),
    );
    const f = await makeFeedback(A.ws.id, "Waiting while the provider's quota is used up");
    const res = await classifyOne(A.ws.id, f.id);
    expect(res).toMatchObject({ outcome: "rate_limited", retryAfterSeconds: 2 });
    expect(await row(f.id)).toMatchObject({
      classificationStatus: "PENDING",
      classificationAttempts: 0,
      classificationError: null,
      sentiment: null,
    });
    expect(await embeddingCount()).toBe(0);
    expect(await testPrisma.feedbackTheme.count()).toBe(0);
  });

  it("never pushes a healthy item into NEEDS_REVIEW, however many times the limit is hit (unlike a real failure)", async () => {
    const f = await makeFeedback(A.ws.id, "Healthy item that keeps meeting a full quota");
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw quota();
        }).llm,
      }),
    );
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("rate_limited");
    expect(await row(f.id)).toMatchObject({ classificationStatus: "PENDING", classificationAttempts: 0 });
    const g = await makeFeedback(A.ws.id, "Item that genuinely fails at the provider");
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw new AIProviderError("The AI provider returned HTTP 400: bad request", false, 400);
        }).llm,
      }),
    );
    for (let i = 0; i < MAX_ATTEMPTS; i++) await classifyOne(A.ws.id, g.id);
    expect((await row(g.id)).classificationStatus).toBe("NEEDS_REVIEW"); // real failures still count
    setAIRuntimeForTests(mockRuntime({ llm: new MockJsonLlm() }));
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("classified"); // and the healthy one works once quota returns
  });

  it("a forced retry of an item that needs review leaves it exactly as it was when the limit is hit", async () => {
    const f = await makeFeedback(A.ws.id, "Needs a human, and the provider is busy");
    await testPrisma.feedback.update({
      where: { id: f.id },
      data: { classificationStatus: "NEEDS_REVIEW", classificationAttempts: MAX_ATTEMPTS, classificationError: "earlier failure" },
    });
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw quota();
        }).llm,
      }),
    );
    expect((await classifyOne(A.ws.id, f.id, { force: true })).outcome).toBe("rate_limited");
    expect(await row(f.id)).toMatchObject({
      classificationStatus: "NEEDS_REVIEW",
      classificationAttempts: MAX_ATTEMPTS,
      classificationError: "earlier failure",
    });
  });
});

describe("batches respect the provider's limits", () => {
  it("stop at the first rate limit instead of hammering the provider; earlier successes are kept", async () => {
    const inner = new MockJsonLlm();
    const { llm, calls } = scriptedLlm((req, n) => {
      if (n >= 3) throw quota(5000);
      return inner.completeJson(req);
    });
    setAIRuntimeForTests(mockRuntime({ maxBatch: 5, llm }));
    for (let i = 0; i < 6; i++) await makeFeedback(A.ws.id, `Queue item ${i} about exports crashing`);
    const res = await classifyPending(A.ws.id, 10);
    expect(res).toMatchObject({ classified: 2, rateLimited: true, retryAfterSeconds: 5, stoppedEarly: "rate_limit", processed: 3 });
    expect(calls).toHaveLength(3); // the 4th item was never tried
    expect(res.remaining).toBe(4);
    expect(await testPrisma.feedback.count({ where: { classificationStatus: "CLASSIFIED" } })).toBe(2);
  });

  it("never take more than the provider's batch size, and send one request at a time to a rate-limited provider", async () => {
    let inFlight = 0,
      peak = 0;
    const inner = new MockJsonLlm();
    const llm = scriptedLlm(async (req) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      return inner.completeJson(req);
    }).llm;
    setAIRuntimeForTests(mockRuntime({ maxBatch: 3, llm }));
    for (let i = 0; i < 8; i++) await makeFeedback(A.ws.id, `Batch limit item ${i} about billing`);
    const res = await classifyPending(A.ws.id, 25);
    expect(res.processed).toBe(3);
    expect(res.remaining).toBe(5);
    expect(peak).toBe(1);
  });

  it("stop starting new items once the time budget is spent, and say why", async () => {
    const inner = new MockJsonLlm();
    setAIRuntimeForTests(
      mockRuntime({
        maxBatch: 5,
        llm: scriptedLlm(async (req) => {
          await new Promise((r) => setTimeout(r, 90));
          return inner.completeJson(req);
        }).llm,
      }),
    );
    for (let i = 0; i < 5; i++) await makeFeedback(A.ws.id, `Slow provider item ${i} about export`);
    const res = await classifyPending(A.ws.id, 5, { timeBudgetMs: 120 });
    expect(res.stoppedEarly).toBe("time");
    expect(res.processed).toBeGreaterThanOrEqual(1);
    expect(res.processed).toBeLessThan(5);
    expect(res.remaining).toBe(5 - res.classified);
    expect((await classifyPending(A.ws.id, 5, { timeBudgetMs: 0 })).processed).toBe(0); // nothing is started with no budget
  });

  it("the classify endpoint reports the rate limit so the UI can stop and explain", async () => {
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw quota(7000);
        }).llm,
      }),
    );
    await makeFeedback(A.ws.id, "Pending item for the endpoint test");
    asUser(A.analyst.id);
    const res = await classifyBatchRoute.POST(jsonReq("POST", {}));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({ rateLimited: true, retryAfterSeconds: 7, stoppedEarly: "rate_limit", classified: 0, remaining: 1 });
  });
});

describe("provider errors reach the user as clear API responses", () => {
  const seedIndex = async () => {
    for (const t of ["The PDF export crashes every time", "Exporting reports to PDF fails with a timeout"])
      await classifyOne(A.ws.id, (await makeFeedback(A.ws.id, t)).id);
  };

  it("Ask LOOP: a provider rate limit becomes a 429 with Retry-After (not a 500)", async () => {
    await seedIndex();
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw quota(5000);
        }).llm,
      }),
    );
    asUser(A.analyst.id);
    const res = await askRoute.POST(jsonReq("POST", { question: "Why does the PDF export crash?" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("5");
    const body = await res.json();
    expect(body.error.code).toBe("AI_RATE_LIMITED");
    expect(body.error.message).toMatch(/free tiers allow only a few/);
  });

  it("Ask LOOP: any other provider failure becomes a 502 that says why, without leaking secrets", async () => {
    await seedIndex();
    setAIRuntimeForTests(
      mockRuntime({
        llm: scriptedLlm(() => {
          throw new AIProviderError("The AI provider returned HTTP 404: models/gemini-9 is not found for API version v1beta", false, 404);
        }).llm,
      }),
    );
    asUser(A.viewer.id);
    const res = await askRoute.POST(jsonReq("POST", { question: "Why does the PDF export crash?" }));
    const body = await res.json();
    expect(res.status).toBe(502);
    expect(body.error).toMatchObject({ code: "AI_PROVIDER_ERROR", message: expect.stringContaining("models/gemini-9 is not found") });
  });
});
