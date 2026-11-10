import { z } from "zod";
import { AnthropicJsonLlm } from "@/lib/ai/anthropic";
import { AIConfigError } from "@/lib/ai/errors";
import { MockEmbedder, MockJsonLlm } from "@/lib/ai/mock";
import { OpenAIEmbedder, OpenAIJsonLlm } from "@/lib/ai/openai";
import type { AIRuntime, Embedder, JsonLlm } from "@/lib/ai/types";

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const opt = <T extends z.ZodTypeAny>(s: T) => z.preprocess(emptyToUndefined, s.optional());

const envSchema = z.object({
  AI_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["mock", "openai", "anthropic"]).default("mock")),
  OPENAI_API_KEY: opt(z.string().min(10)),
  ANTHROPIC_API_KEY: opt(z.string().min(10)),
  OPENAI_MODEL: z.preprocess(emptyToUndefined, z.string().default("gpt-4o-mini")),
  ANTHROPIC_MODEL: z.preprocess(emptyToUndefined, z.string().default("claude-haiku-5-5")),
  EMBEDDING_MODEL: z.preprocess(emptyToUndefined, z.string().default("text-embedding-3-small")),
  EMBEDDING_PROVIDER: opt(z.enum(["openai", "mock"])),
  THEME_SIM_THRESHOLD: opt(z.coerce.number().min(0.1).max(0.99)),
});

/**
 * Builds the provider from environment variables. Defaults to the offline mock so nothing live is ever
 * enabled by accident: a real provider is used only when AI_PROVIDER names it AND its key is present.
 */
export function buildAIRuntime(env: Record<string, string | undefined> = process.env): AIRuntime {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new AIConfigError(`Invalid AI configuration: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}.`);
  const c = parsed.data;
  const theme = c.THEME_SIM_THRESHOLD;

  if (c.AI_PROVIDER === "mock") {
    return { provider: "mock", isLive: false, llmModel: "mock", llm: new MockJsonLlm(), embedder: new MockEmbedder(theme) };
  }

  const embedder = (): Embedder => {
    const choice = c.EMBEDDING_PROVIDER ?? (c.AI_PROVIDER === "openai" ? "openai" : undefined);
    if (choice === "mock") return new MockEmbedder(theme);
    if (choice === "openai" || (!choice && c.OPENAI_API_KEY)) {
      if (!c.OPENAI_API_KEY) throw new AIConfigError("OPENAI_API_KEY is required for OpenAI embeddings.");
      return new OpenAIEmbedder({ apiKey: c.OPENAI_API_KEY, model: c.EMBEDDING_MODEL, themeSimilarity: theme });
    }
    throw new AIConfigError(
      "Anthropic has no embeddings API. Set EMBEDDING_PROVIDER=openai (with OPENAI_API_KEY), or EMBEDDING_PROVIDER=mock for development only.",
    );
  };

  if (c.AI_PROVIDER === "openai") {
    if (!c.OPENAI_API_KEY) throw new AIConfigError("AI_PROVIDER=openai requires OPENAI_API_KEY.");
    const llm: JsonLlm = new OpenAIJsonLlm({ apiKey: c.OPENAI_API_KEY, model: c.OPENAI_MODEL });
    const emb = embedder();
    return { provider: "openai", isLive: true, llmModel: c.OPENAI_MODEL, llm, embedder: emb };
  }

  if (!c.ANTHROPIC_API_KEY) throw new AIConfigError("AI_PROVIDER=anthropic requires ANTHROPIC_API_KEY.");
  const emb = embedder();
  return {
    provider: "anthropic",
    isLive: true,
    llmModel: c.ANTHROPIC_MODEL,
    llm: new AnthropicJsonLlm({ apiKey: c.ANTHROPIC_API_KEY, model: c.ANTHROPIC_MODEL }),
    embedder: emb,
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
    };
  } catch (err) {
    return { configured: false as const, error: err instanceof AIConfigError ? err.message : "AI configuration error." };
  }
}
