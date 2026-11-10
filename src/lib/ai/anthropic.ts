import { AIOutputError } from "@/lib/ai/errors";
import { extractJsonObject, postJson, type FetchLike } from "@/lib/ai/http";
import type { JsonLlm, JsonLlmRequest } from "@/lib/ai/types";

/** Anthropic offers no embeddings endpoint, so this class only does text generation. */
export class AnthropicJsonLlm implements JsonLlm {
  readonly name = "anthropic";
  constructor(private cfg: { apiKey: string; model: string; fetchImpl?: FetchLike; timeoutMs?: number }) {}

  async completeJson(req: JsonLlmRequest): Promise<unknown> {
    const json = (await postJson(
      this.cfg.fetchImpl ?? fetch,
      "https://api.anthropic.com/v1/messages",
      { "x-api-key": this.cfg.apiKey, "anthropic-version": "2023-06-01" },
      { model: this.cfg.model, max_tokens: 1500, temperature: 0, system: req.system, messages: [{ role: "user", content: req.user }] },
      this.cfg.timeoutMs,
    )) as { content?: { type: string; text?: string }[] };
    const text = json.content?.find((b) => b.type === "text")?.text;
    if (typeof text !== "string") throw new AIOutputError("The model returned no text.");
    return extractJsonObject(text);
  }
}
