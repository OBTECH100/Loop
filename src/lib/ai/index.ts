import { z } from "zod";
import { AnthropicJsonLlm } from "@/lib/ai/anthropic";
import { AIConfigError } from "@/lib/ai/errors";
import { MockEmbedder, MockJsonLlm } from "@/lib/ai/mock";
import { OpenAIEmbedder, OpenAIJsonLlm } from "@/lib/ai/openai";
import { Throttle } from "@/lib/ai/throttle";
import type { AIRuntime, Embedder } from "@/lib/ai/types";

/** Google's OpenAI-compatible endpoint: the same chat/embeddings wire format as OpenAI, so one client serves both. */
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const opt = <T extends z.ZodTypeAny>(s: T) => z.preprocess(emptyToUndefined, s.optional());
const withDefault = <T extends z.ZodTypeAny>(s: T) => z.preprocess(emptyToUndefined, s);

const envSchema = z.object({
  AI_PROVIDER: withDefault(z.enum(["mock", "openai", "anthropic", "gemini"]).default("mock")),
  OPENAI_API_KEY: opt(z.string().min(10)),
  OPENAI_BASE_URL: opt(z.string().url()),
  ANTHROPIC_API_KEY: opt(z.string().min(10)),
  GEMINI_API_KEY: opt(z.string().min(10)),
  GEMINI_BASE_URL: opt(z.string().url()),
  OPENAI_MODEL: withDefault(z.string().default("gpt-4o-mini")),
  ANTHROPIC_MODEL: withDefault(z.string().default("claude-haiku-5-5")),
  // A Flash-LITE model on purpose: on Google's free tier the regular Flash models allow only a few requests per DAY.
  GEMINI_MODEL: withDefault(z.string().default("gemini-3.5-flash-lite")),
  GEMINI_EMBEDDING_MODEL: withDefault(z.string().default("gemini-embedding-001")),
  GEMINI_REASONING_EFFORT: opt(z.enum(["none", "minimal", "low", "medium", "high"])),
  // Requests per minute LOOP will send (below Google's free-tier limit, which is per project and per model). 0 = no limit.
  GEMINI_CHAT_RPM: withDefault(z.coerce.number().int().min(0).max(1000).default(8)),
  GEMINI_EMBED_RPM: withDefault(z.coerce.number().int().min(0).max(1000).default(30)),
  GEMINI_TIER: withDefault(z.enum(["free", "paid"]).default("free")),
  EMBEDDING_MODEL: withDefault(z.string().default("text-embedding-3-small")),
  EMBEDDING_PROVIDER: opt(z.enum(["openai", "gemini", "mock"])),
  THEME_SIM_THRESHOLD: opt(z.coerce.number().min(0.1).max(0.99)),
});

/** Never send an API key over plain HTTP to a remote host (http is allowed only for a local test server). */
function safeBaseUrl(url: string | undefined, name: string): string | undefined {
  if (!url) return undefined;
  const clean = url.replace(/\/+$/, "");
  if (!/^https:\/\//.test(clean) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(clean))
    throw new AIConfigError(`${name} must use https (http is allowed only for localhost).`);
  return clean;
}

const FREE_TIER_NOTICE =
  "Gemini free tier: Google may use prompts and responses to improve its products. Use demo or simulated data only, not real customer feedback.";

/**
 * Builds the provider from environment variables. Defaults to the offline mock so nothing live is ever enabled by
 * accident: a real provider is used only when AI_PROVIDER names it AND its key is present.
 */
export function buildAIRuntime(env: Record<string, string | undefined> = process.env): AIRuntime {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new AIConfigError(`Invalid AI configuration: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}.`);
  const c = parsed.data;
  const theme = c.THEME_SIM_THRESHOLD;
  const openaiBase = safeBaseUrl(c.OPENAI_BASE_URL, "OPENAI_BASE_URL");
  const geminiBase = safeBaseUrl(c.GEMINI_BASE_URL, "GEMINI_BASE_URL") ?? GEMINI_BASE_URL;

  if (c.AI_PROVIDER === "mock") {
    return { provider: "mock", isLive: false, maxBatch: 25, llmModel: "mock", llm: new MockJsonLlm(), embedder: new MockEmbedder(theme) };
  }

  const embedderFor = (choice: "openai" | "gemini" | "mock"): Embedder => {
    if (choice === "mock") return new MockEmbedder(theme);
    if (choice === "openai") {
      if (!c.OPENAI_API_KEY) throw new AIConfigError("OPENAI_API_KEY is required for OpenAI embeddings.");
      return new OpenAIEmbedder({ apiKey: c.OPENAI_API_KEY, model: c.EMBEDDING_MODEL, themeSimilarity: theme, baseUrl: openaiBase });
    }
    if (!c.GEMINI_API_KEY) throw new AIConfigError("GEMINI_API_KEY is required for Gemini embeddings.");
    return new OpenAIEmbedder({
      apiKey: c.GEMINI_API_KEY,
      model: c.GEMINI_EMBEDDING_MODEL,
      baseUrl: geminiBase,
      themeSimilarity: theme,
      sendDimensions: true, // ask for 1536 so the vector fits the database column
      normalize: true, // Gemini only normalises its full-size vectors; unit length keeps similarities well behaved
      throttle: new Throttle(c.GEMINI_EMBED_RPM),
    });
  };
  const defaultEmbedder = (): Embedder => {
    const choice =
      c.EMBEDDING_PROVIDER ??
      (c.AI_PROVIDER === "openai" ? "openai" : c.AI_PROVIDER === "gemini" ? "gemini" : c.OPENAI_API_KEY ? "openai" : undefined);
    if (!choice)
      throw new AIConfigError(
        "Anthropic has no embeddings API. Set EMBEDDING_PROVIDER=openai (with OPENAI_API_KEY), gemini (with GEMINI_API_KEY), or mock for development only.",
      );
    return embedderFor(choice);
  };

  if (c.AI_PROVIDER === "openai") {
    if (!c.OPENAI_API_KEY) throw new AIConfigError("AI_PROVIDER=openai requires OPENAI_API_KEY.");
    const llm = new OpenAIJsonLlm({ apiKey: c.OPENAI_API_KEY, model: c.OPENAI_MODEL, baseUrl: openaiBase });
    return { provider: "openai", isLive: true, maxBatch: 25, llmModel: c.OPENAI_MODEL, llm, embedder: defaultEmbedder() };
  }

  if (c.AI_PROVIDER === "gemini") {
    if (!c.GEMINI_API_KEY) throw new AIConfigError("AI_PROVIDER=gemini requires GEMINI_API_KEY (create one in Google AI Studio).");
    const llm = new OpenAIJsonLlm({
      apiKey: c.GEMINI_API_KEY,
      model: c.GEMINI_MODEL,
      baseUrl: geminiBase,
      name: "gemini",
      sendTemperature: true,
      reasoningEffort: c.GEMINI_REASONING_EFFORT,
      throttle: new Throttle(c.GEMINI_CHAT_RPM),
    });
    // Each item costs one chat call, so keep a request's batch small enough to finish inside the host's time limit.
    const maxBatch = c.GEMINI_CHAT_RPM > 0 ? Math.min(25, Math.max(1, Math.floor(c.GEMINI_CHAT_RPM * 0.6))) : 25;
    return {
      provider: "gemini",
      isLive: true,
      maxBatch,
      llmModel: c.GEMINI_MODEL,
      llm,
      embedder: defaultEmbedder(),
      dataNotice: c.GEMINI_TIER === "free" ? FREE_TIER_NOTICE : undefined,
    };
  }

  if (!c.ANTHROPIC_API_KEY) throw new AIConfigError("AI_PROVIDER=anthropic requires ANTHROPIC_API_KEY.");
  const embedder = defaultEmbedder();
  return {
    provider: "anthropic",
    isLive: true,
    maxBatch: 25,
    llmModel: c.ANTHROPIC_MODEL,
    llm: new AnthropicJsonLlm({ apiKey: c.ANTHROPIC_API_KEY, model: c.ANTHROPIC_MODEL }),
    embedder,
  };
}

let cached: AIRuntime | null = null;
let override: AIRuntime | null = null;

export function getAIRuntime(): AIRuntime {
  if (override) return override;
  return (cached ??= buildAIRuntime());
}

/** Test hook: inject a fake runtime (e.g. an LLM that fails or lies). Pass null to restore. */
export function setAIRuntimeForTests(runtime: AIRuntime | null) {
  override = runtime;
}

/** Test hook: forget the cached runtime so changed environment variables are re-read. */
export function resetAIRuntimeCache() {
  cached = null;
}

export function getAIStatus() {
  try {
    const r = getAIRuntime();
    return {
      configured: true as const,
      provider: r.provider,
      live: r.isLive,
      llmModel: r.llmModel,
      embeddingModel: r.embedder.model,
      embeddingsLive: r.embedder.isLive,
      maxBatch: r.maxBatch,
      dataNotice: r.dataNotice,
    };
  } catch (err) {
    return { configured: false as const, error: err instanceof AIConfigError ? err.message : "AI configuration error." };
  }
}
