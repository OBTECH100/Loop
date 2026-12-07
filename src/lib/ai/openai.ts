import { AIOutputError, AIProviderError } from "@/lib/ai/errors";
import { extractJsonObject, getJson, postJson, type FetchLike } from "@/lib/ai/http";
import type { Throttle } from "@/lib/ai/throttle";
import { EMBEDDING_DIMS, type Embedder, type JsonLlm, type JsonLlmRequest, type Usage } from "@/lib/ai/types";

export const OPENAI_BASE_URL = "https://api.openai.com/v1";

/**
 * These two classes speak the OpenAI "chat completions" and "embeddings" wire format. OpenAI uses them directly, and
 * so does Google's Gemini through its OpenAI-compatible endpoint (see index.ts), hence the `name`/`throttle` options.
 *
 * Only some OpenAI model families accept a `temperature`: the newer reasoning-style models (o1/o3/o4, gpt-5...) reject
 * anything but their default with HTTP 400, so we send `temperature: 0` (stable output) only where it is allowed.
 */
export const supportsTemperature = (model: string) => /^(gpt-3\.5|gpt-4|chatgpt-4o)/.test(model);

/** text-embedding-3-* can be asked for a specific size, which lets the larger model fit our 1536-dimension column. */
export const supportsDimensions = (model: string) => model.startsWith("text-embedding-3");

interface Cfg {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** Label for the provider behind this endpoint (default "openai"). */
  name?: string;
  throttle?: Throttle;
}

const norm = (v: number[]) => {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return n > 0 ? v.map((x) => x / n) : v;
};

export class OpenAIJsonLlm implements JsonLlm {
  readonly name: string;
  readonly usage: Usage = { requests: 0, promptTokens: 0, completionTokens: 0 };
  constructor(private cfg: Cfg & { model: string; sendTemperature?: boolean; reasoningEffort?: string }) {
    this.name = cfg.name ?? "openai";
  }

  async completeJson(req: JsonLlmRequest): Promise<unknown> {
    await this.cfg.throttle?.wait();
    const json = (await postJson(
      this.cfg.fetchImpl ?? fetch,
      `${this.cfg.baseUrl ?? OPENAI_BASE_URL}/chat/completions`,
      { authorization: `Bearer ${this.cfg.apiKey}` },
      {
        model: this.cfg.model,
        ...((this.cfg.sendTemperature ?? supportsTemperature(this.cfg.model)) ? { temperature: 0 } : {}),
        ...(this.cfg.reasoningEffort ? { reasoning_effort: this.cfg.reasoningEffort } : {}),
        // JSON mode: OpenAI requires the word "JSON" to appear in the messages; every prompt says "ONE JSON object".
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
      },
      this.cfg.timeoutMs,
      [this.cfg.apiKey],
    )) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    this.usage.requests += 1;
    this.usage.promptTokens += json.usage?.prompt_tokens ?? 0;
    this.usage.completionTokens += json.usage?.completion_tokens ?? 0;
    const choice = json.choices?.[0];
    if (typeof choice?.message?.content !== "string") throw new AIOutputError("The model returned no content.");
    if (choice.finish_reason === "length") throw new AIOutputError("The model's answer was cut off before it finished.");
    return extractJsonObject(choice.message.content);
  }
}

export class OpenAIEmbedder implements Embedder {
  readonly isLive = true;
  readonly usage: Usage = { requests: 0, promptTokens: 0, completionTokens: 0 };
  readonly minSimilarity: number;
  readonly themeSimilarity: number;
  constructor(private cfg: Cfg & { model: string; themeSimilarity?: number; sendDimensions?: boolean; normalize?: boolean }) {
    this.minSimilarity = 0.25; // starting point, not tuned against real data
    this.themeSimilarity = cfg.themeSimilarity ?? 0.6;
  }
  get model() {
    return this.cfg.model;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += 100) {
      const batch = texts.slice(i, i + 100);
      await this.cfg.throttle?.wait();
      const json = (await postJson(
        this.cfg.fetchImpl ?? fetch,
        `${this.cfg.baseUrl ?? OPENAI_BASE_URL}/embeddings`,
        { authorization: `Bearer ${this.cfg.apiKey}` },
        {
          model: this.cfg.model,
          input: batch,
          ...((this.cfg.sendDimensions ?? supportsDimensions(this.cfg.model)) ? { dimensions: EMBEDDING_DIMS } : {}),
        },
        this.cfg.timeoutMs,
        [this.cfg.apiKey],
      )) as { data?: { index: number; embedding: number[] }[]; usage?: { prompt_tokens?: number; total_tokens?: number } };
      this.usage.requests += 1;
      this.usage.promptTokens += json.usage?.prompt_tokens ?? json.usage?.total_tokens ?? 0;
      const data = json.data;
      if (!Array.isArray(data) || data.length !== batch.length)
        throw new AIProviderError("The embeddings response did not match the request.", false);
      for (const d of [...data].sort((a, b) => a.index - b.index)) {
        if (!Array.isArray(d.embedding) || d.embedding.length !== EMBEDDING_DIMS) {
          throw new AIProviderError(
            `Embedding model "${this.cfg.model}" returned ${d.embedding?.length ?? 0} dimensions; LOOP's database stores ${EMBEDDING_DIMS}. Use a model that supports a ${EMBEDDING_DIMS}-dimension output (text-embedding-3-small/-large, or gemini-embedding-001).`,
            false,
          );
        }
        out.push(this.cfg.normalize ? norm(d.embedding) : d.embedding);
      }
    }
    return out;
  }
}

/** Lists the model ids the key can use (OpenAI-compatible `GET /models`). Used by `npm run ai:check` to help pick a name. */
export async function listModels(cfg: { apiKey: string; baseUrl?: string; fetchImpl?: FetchLike }): Promise<string[]> {
  const json = (await getJson(
    cfg.fetchImpl ?? fetch,
    `${cfg.baseUrl ?? OPENAI_BASE_URL}/models`,
    { authorization: `Bearer ${cfg.apiKey}` },
    30_000,
    [cfg.apiKey],
  )) as { data?: { id?: string }[] };
  return (json.data ?? [])
    .map((m) => String(m.id ?? "").replace(/^models\//, ""))
    .filter(Boolean)
    .sort();
}
