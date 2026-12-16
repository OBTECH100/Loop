import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { startFakeServer } from "../../scripts/fake-openai";
import { buildAIRuntime, setAIRuntimeForTests } from "@/lib/ai";
import { listModels } from "@/lib/ai/openai";
import { classifyPrompt } from "../helpers/ai";
import { askLoop } from "@/services/ask.service";
import { backfillEmbeddings } from "@/services/embedding.service";
import { classifyOne, classifyPending } from "@/services/classification.service";
import { generateReport } from "@/services/report.service";
import { draftReply } from "@/services/reply.service";
import { checkReply } from "@/lib/reply";
import { reportInputSchema } from "@/lib/validations/analytics";
import * as askRoute from "@/app/api/ai/ask/route";
import type { AuthContext } from "@/lib/session";

/**
 * LOOP's AI layer run against a fake OpenAI / Gemini server over REAL HTTP (see scripts/fake-openai.ts). This exercises
 * the actual client code, request shapes, headers, error parsing, retries and throttling end to end. It shows LOOP follows
 * the documented API behaviour I encoded in the fake; it does not prove the real services behave identically.
 */
type Server = Awaited<ReturnType<typeof startFakeServer>>;
let openai: Server, gemini: Server;
let A: Awaited<ReturnType<typeof makeWorkspace>>;
let ctx: AuthContext;
let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;

const openaiEnv = (over: Record<string, string> = {}) => ({
  AI_PROVIDER: "openai",
  OPENAI_API_KEY: `sk-fake-ok-${uniq()}-0123456789`,
  OPENAI_BASE_URL: openai.url,
  ...over,
});
const geminiEnv = (over: Record<string, string> = {}) => ({
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: `AIzaFakeOk${uniq()}0123456789012`,
  GEMINI_BASE_URL: gemini.url,
  GEMINI_CHAT_RPM: "0",
  GEMINI_EMBED_RPM: "0",
  GEMINI_TIER: "paid",
  ...over,
});
const use = (env: Record<string, string>) => {
  const rt = buildAIRuntime(env);
  setAIRuntimeForTests(rt);
  return rt;
};
const chats = (s: Server) => s.requests.filter((r) => r.path.endsWith("/chat/completions"));
const embeds = (s: Server) => s.requests.filter((r) => r.path.endsWith("/embeddings"));
const texts = [
  "The PDF export crashes every time we try",
  "Exporting reports to PDF fails with a timeout",
  "Love the onboarding checklist, setup was easy",
];
const addFeedback = async () => {
  for (const t of texts) await makeFeedback(A.ws.id, t);
};
const row = (id: string) => testPrisma.feedback.findUniqueOrThrow({ where: { id } });

beforeAll(async () => {
  openai = await startFakeServer({ flavor: "openai" });
  gemini = await startFakeServer({ flavor: "gemini" });
});
afterAll(async () => {
  await openai.close();
  await gemini.close();
});
beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  ctx = { userId: A.analyst.id, workspaceId: A.ws.id, role: "ANALYST", name: "t", email: "t" };
  openai.requests.length = 0;
  gemini.requests.length = 0;
  asUser(null);
});
afterEach(() => setAIRuntimeForTests(null));

describe("OpenAI over real HTTP", () => {
  it("classifies, indexes, answers with citations and writes a verified AI report", async () => {
    const rt = use(openaiEnv());
    await addFeedback();
    expect(await classifyPending(A.ws.id, 10)).toMatchObject({ classified: 3, failed: 0, remaining: 0 });
    const emb = await testPrisma.$queryRaw<
      { model: string; n: number }[]
    >`SELECT model, count(*)::int AS n FROM "Embedding" GROUP BY model`;
    expect(emb).toEqual([{ model: "text-embedding-3-small", n: 3 }]);
    expect(await testPrisma.feedbackTheme.count()).toBeGreaterThan(0);

    const answer = await askLoop(ctx, "Why does the PDF export crash?");
    expect(answer).toMatchObject({ grounded: true, provider: "openai", live: true });
    expect(answer.sources.filter((s) => s.cited).length).toBeGreaterThan(0);

    const report = await generateReport(ctx, reportInputSchema.parse({}));
    expect(report.content).toMatchObject({ narrativeSource: "ai", narrativeNote: null, provider: { name: "openai", live: true } });

    // what actually went over the wire
    expect(
      chats(openai).every((r) => r.body.temperature === 0 && (r.body.response_format as { type: string }).type === "json_object"),
    ).toBe(true);
    expect(embeds(openai).every((r) => r.body.dimensions === 1536)).toBe(true);
    expect(rt.llm.usage?.requests).toBeGreaterThan(3);
    expect(rt.embedder.usage?.requests).toBeGreaterThan(3);
  }, 30_000);

  it("works with a reasoning-style model: temperature is not sent (the API would reject it)", async () => {
    use(openaiEnv({ OPENAI_MODEL: "gpt-5-mini" }));
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("classified");
    expect("temperature" in chats(openai)[0].body).toBe(false);
    // and the fake really does enforce that rule, so this test proves something
    const direct = await fetch(`${openai.url}/chat/completions`, {
      method: "POST",
      headers: { authorization: "Bearer sk-fake-ok-direct-123456", "content-type": "application/json" },
      body: JSON.stringify({ model: "gpt-5-mini", temperature: 0, messages: [{ role: "user", content: "hi, reply in JSON" }] }),
    });
    expect(direct.status).toBe(400);
    expect((await direct.json()).error.message).toMatch(/Unsupported value: 'temperature'/);
  });

  it("the JSON-mode rule ('messages must contain the word json') is enforced by the server, and LOOP's prompts satisfy it", async () => {
    const direct = await fetch(`${openai.url}/chat/completions`, {
      method: "POST",
      headers: { authorization: "Bearer sk-fake-ok-direct-123456", "content-type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(direct.status).toBe(400);
    use(openaiEnv());
    const f = await makeFeedback(A.ws.id, "Love the onboarding checklist, setup was easy");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("classified");
  });

  it("text-embedding-3-large fits the 1536-dimension column because LOOP asks for that size", async () => {
    use(openaiEnv({ EMBEDDING_MODEL: "text-embedding-3-large" }));
    await addFeedback();
    expect(await backfillEmbeddings(ctx, 50)).toMatchObject({ embedded: 3, remaining: 0, model: "text-embedding-3-large" });
    expect(embeds(openai)[0].body.dimensions).toBe(1536);
  });

  it("retries a 429, waiting what the provider asked, and still succeeds on the first attempt", async () => {
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-429once-${uniq()}-0123456789` }));
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    expect((await classifyOne(A.ws.id, f.id)).outcome).toBe("classified");
    expect(chats(openai)).toHaveLength(2); // the 429, then the retry
    expect((await row(f.id)).classificationAttempts).toBe(1);
  }, 15_000);

  it("a provider that keeps saying 429 leaves the item queued (attempt handed back), and 500s count as real failures", async () => {
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-429always-${uniq()}-0123456789` }));
    const f = await makeFeedback(A.ws.id, "Item while the provider is rate limiting");
    expect(await classifyOne(A.ws.id, f.id)).toMatchObject({ outcome: "rate_limited" });
    expect(await row(f.id)).toMatchObject({ classificationStatus: "PENDING", classificationAttempts: 0 });
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-500-${uniq()}-0123456789` }));
    const g = await makeFeedback(A.ws.id, "Item while the provider is broken");
    const res = await classifyOne(A.ws.id, g.id);
    expect(res).toMatchObject({ outcome: "failed", error: expect.stringContaining("HTTP 500") });
    expect(await row(g.id)).toMatchObject({ classificationStatus: "FAILED", classificationAttempts: 1 });
  }, 20_000);

  it("a bad key is reported plainly, without echoing the key", async () => {
    const key = `badkey-${uniq()}-secretpart`;
    use(openaiEnv({ OPENAI_API_KEY: key }));
    const f = await makeFeedback(A.ws.id, "Item with a wrong key");
    const res = await classifyOne(A.ws.id, f.id);
    expect(res.outcome).toBe("failed");
    expect(res.error).toContain("HTTP 401: Incorrect API key provided");
    expect(res.error).toContain("Check the API key");
    expect(res.error).not.toContain(key);
    expect((await row(f.id)).classificationError).not.toContain("secretpart");
  });

  it.each([
    ["not JSON at all", "badjson", /valid JSON/],
    ["JSON in the wrong shape", "wrongshape", /required format/],
  ])(
    "saves nothing when the model replies with %s",
    async (_n, marker, message) => {
      use(openaiEnv({ OPENAI_API_KEY: `sk-fake-${marker}-${uniq()}-0123456789` }));
      const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
      const res = await classifyOne(A.ws.id, f.id);
      expect(res).toMatchObject({ outcome: "failed", error: expect.stringMatching(message) });
      expect(await row(f.id)).toMatchObject({ sentiment: null, classificationStatus: "FAILED" });
      expect(await testPrisma.feedbackTheme.count()).toBe(0);
    },
    10_000,
  );

  it("a report whose AI narrative invents a number and a quotation is rejected and replaced by the computed one", async () => {
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-fabricate-${uniq()}-0123456789` }));
    await addFeedback();
    await classifyPending(A.ws.id, 10);
    const report = await generateReport(ctx, reportInputSchema.parse({}));
    expect(report.content.narrativeSource).toBe("computed");
    expect(report.content.narrativeNote).toMatch(/9999|quotation/);
    expect(JSON.stringify(report.content.narrative)).not.toMatch(/9999|quarterly revenue/);
  }, 20_000);
});

describe("customer reply drafts over real HTTP", () => {
  it.each([
    ["OpenAI", () => use(openaiEnv()), () => openai],
    ["Gemini", () => use(geminiEnv()), () => gemini],
  ])("%s: returns a draft that passes the safety check, and the request carries the safety rules", async (_n, setup, server) => {
    setup();
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time on my iPad");
    const d = await draftReply(ctx, f.id, "friendly");
    expect(d).toMatchObject({ source: "ai", note: null, provider: { live: true } });
    expect(checkReply(d.reply)).toEqual({ ok: true });
    const sent = chats(server()).at(-1)!.body as { messages: { role: string; content: string }[]; response_format: { type: string } };
    expect(sent.response_format.type).toBe("json_object");
    expect(sent.messages[0].content).toMatch(/Do NOT promise a fix, a date, a timeframe, a refund/);
    expect(sent.messages[1].content).toContain("<feedback>\nThe PDF export crashes every time on my iPad\n</feedback>");
  });

  it("a model that promises a refund and a deadline is overruled by the safety check, even over real HTTP", async () => {
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-promise-${uniq()}-0123456789` }));
    const f = await makeFeedback(A.ws.id, "Please refund me, the export is broken");
    const d = await draftReply(ctx, f.id, "friendly");
    expect(d.source).toBe("template");
    expect(d.note).toMatch(/replaced by a standard reply because the draft/);
    expect(d.reply).not.toMatch(/refund|tomorrow|promise/i);
  });

  it("a model that answers in the wrong shape produces the standard reply with an explanation", async () => {
    use(openaiEnv({ OPENAI_API_KEY: `sk-fake-wrongshape-${uniq()}-0123456789` }));
    const f = await makeFeedback(A.ws.id, "The export is slow");
    expect(await draftReply(ctx, f.id, "formal")).toMatchObject({
      source: "template",
      note: "The AI did not return a usable draft, so this is a standard reply.",
    });
  });
});

describe("Gemini (free tier) over real HTTP", () => {
  it("runs the whole pipeline on the default Flash-Lite model with 1536-dim, unit-length embeddings", async () => {
    const rt = use(geminiEnv());
    expect(rt.llmModel).toBe("gemini-3.5-flash-lite");
    await addFeedback();
    expect(await classifyPending(A.ws.id, 10)).toMatchObject({ classified: 3, failed: 0 });
    const norms = await testPrisma.$queryRaw<
      { model: string; norm: number }[]
    >`SELECT model, vector_norm(vector)::float8 AS norm FROM "Embedding"`;
    expect(norms).toHaveLength(3);
    for (const e of norms) {
      expect(e.model).toBe("gemini-embedding-001");
      expect(e.norm).toBeCloseTo(1, 4); // Gemini returns un-normalised vectors below full size; LOOP normalises them
    }
    expect(embeds(gemini)[0].body).toMatchObject({ model: "gemini-embedding-001", dimensions: 1536 });
    expect(chats(gemini)[0].body).toMatchObject({
      model: "gemini-3.5-flash-lite",
      temperature: 0,
      response_format: { type: "json_object" },
    });
    expect("reasoning_effort" in chats(gemini)[0].body).toBe(false);

    expect(await askLoop(ctx, "Why does the PDF export crash?")).toMatchObject({ grounded: true, provider: "gemini", live: true });
    const report = await generateReport(ctx, reportInputSchema.parse({}));
    expect(report.content).toMatchObject({ narrativeSource: "ai", provider: { name: "gemini", live: true } });
  }, 30_000);

  it("embeds existing feedback in batches (the cheap way to make Ask LOOP work on demo data)", async () => {
    use(geminiEnv());
    await addFeedback();
    expect(await backfillEmbeddings(ctx, 50)).toMatchObject({ embedded: 3, remaining: 0, model: "gemini-embedding-001" });
    expect(embeds(gemini)).toHaveLength(1); // one request for all three texts
    expect(embeds(gemini)[0].body.input).toHaveLength(3);
  });

  it("sends reasoning_effort only when configured", async () => {
    use(geminiEnv({ GEMINI_REASONING_EFFORT: "low" }));
    await classifyOne(A.ws.id, (await makeFeedback(A.ws.id, "The PDF export crashes every time we try")).id);
    expect(chats(gemini)[0].body.reasoning_effort).toBe("low");
  });

  it("a regular Flash model is rate limited on the free tier: LOOP fails fast, keeps the item queued and tells the user", async () => {
    use(geminiEnv({ GEMINI_MODEL: "gemini-3.6-flash" }));
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    const t0 = Date.now();
    const res = await classifyOne(A.ws.id, f.id);
    expect(res).toMatchObject({ outcome: "rate_limited", retryAfterSeconds: 3600 });
    expect(Date.now() - t0).toBeLessThan(3000); // an hour-long Retry-After is not waited out
    expect(chats(gemini)).toHaveLength(1); // and not retried
    expect(await row(f.id)).toMatchObject({ classificationStatus: "PENDING", classificationAttempts: 0 });
    expect(await classifyPending(A.ws.id, 10)).toMatchObject({
      rateLimited: true,
      stoppedEarly: "rate_limit",
      retryAfterSeconds: 3600,
      remaining: 1,
    });
  });

  it("Ask LOOP answers a provider quota error with a 429 and Retry-After, not a crash", async () => {
    use(geminiEnv());
    await addFeedback();
    await classifyPending(A.ws.id, 10);
    use(geminiEnv({ GEMINI_MODEL: "gemini-3.6-flash" })); // the quota runs out for the chat model, embeddings still work
    asUser(A.analyst.id);
    const res = await askRoute.POST(jsonReq("POST", { question: "Why does the PDF export crash?" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("3600");
    expect((await res.json()).error.code).toBe("AI_RATE_LIMITED");
  });

  it("an unknown model name gives a clear 'not found' message", async () => {
    use(geminiEnv({ GEMINI_MODEL: "gemini-does-not-exist-lite" }));
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    const res = await classifyOne(A.ws.id, f.id);
    expect(res).toMatchObject({ outcome: "failed", error: expect.stringContaining("is not found") });
  });

  it("an invalid key is explained even though Google wraps the error in an array", async () => {
    use(geminiEnv({ GEMINI_API_KEY: `not-a-google-key-${uniq()}-abc` }));
    const f = await makeFeedback(A.ws.id, "The PDF export crashes every time we try");
    const res = await classifyOne(A.ws.id, f.id);
    expect(res.error).toContain("HTTP 400: API key not valid");
    expect(res.error).not.toContain("Check the API key"); // that hint is only added for 401/403; Google answers 400 and says it itself
  });

  it("requests are spaced to the configured per-minute budget", async () => {
    const rt = use(geminiEnv({ GEMINI_CHAT_RPM: "600" })); // one every 100 ms
    const req = classifyPrompt("The PDF export crashes every time we try");
    const t0 = Date.now();
    for (let i = 0; i < 4; i++) await rt.llm.completeJson(req);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(280);
  });

  it("lists the models a key can use, without the 'models/' prefix", async () => {
    expect(await listModels({ apiKey: "AIzaFakeOk0123456789012345678", baseUrl: gemini.url })).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-3.6-flash",
      "gemini-embedding-001",
    ]);
  });
});
