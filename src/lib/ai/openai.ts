import { AIOutputError, AIProviderError } from "@/lib/ai/errors";
import { extractJsonObject, postJson, type FetchLike } from "@/lib/ai/http";
import { EMBEDDING_DIMS, type Embedder, type JsonLlm, type JsonLlmRequest } from "@/lib/ai/types";

const BASE = "https://api.openai.com/v1";

export class OpenAIJsonLlm implements JsonLlm {
  readonly name = "openai";
  constructor(private cfg: { apiKey: string; model: string; fetchImpl?: FetchLike; timeoutMs?: number }) {}

  async completeJson(req: JsonLlmRequest): Promise<unknown> {
    const json = (await postJson(
      this.cfg.fetchImpl ?? fetch,
      `${BASE}/chat/completions`,
      { authorization: `Bearer ${this.cfg.apiKey}` },
      {
        model: this.cfg.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
      },
      this.cfg.timeoutMs,
    )) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new AIOutputError("The model returned no content.");
    return extractJsonObject(content);
  }
}

export class OpenAIEmbedder implements Embedder {
  readonly isLive = true;
  readonly minSimilarity: number;
  readonly themeSimilarity: number;
  constructor(private cfg: { apiKey: string; model: string; fetchImpl?: FetchLike; themeSimilarity?: number }) {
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
      const json = (await postJson(
        this.cfg.fetchImpl ?? fetch,
        `${BASE}/embeddings`,
        { authorization: `Bearer ${this.cfg.apiKey}` },
        { model: this.cfg.model, input: batch },
      )) as {
        data?: { index: number; embedding: number[] }[];
      };
      const data = json.data;
      if (!Array.isArray(data) || data.length !== batch.length)
        throw new AIProviderError("The embeddings response did not match the request.", false);
      for (const d of [...data].sort((a, b) => a.index - b.index)) {
        if (!Array.isArray(d.embedding) || d.embedding.length !== EMBEDDING_DIMS) {
          throw new AIProviderError(
            `Embedding model "${this.cfg.model}" returned ${d.embedding?.length ?? 0} dimensions; LOOP's database stores ${EMBEDDING_DIMS}. Use text-embedding-3-small.`,
            false,
          );
        }
        out.push(d.embedding);
      }
    }
    return out;
  }
}
