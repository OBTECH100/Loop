import { MockEmbedder, MockJsonLlm } from "@/lib/ai/mock";
import { classifyRequest } from "@/lib/ai/prompts";
import type { AIRuntime, JsonLlm, JsonLlmRequest } from "@/lib/ai/types";

export const mockRuntime = (over: Partial<AIRuntime> = {}): AIRuntime => ({
  provider: "mock",
  isLive: false,
  maxBatch: 25,
  llmModel: "mock",
  llm: new MockJsonLlm(),
  embedder: new MockEmbedder(),
  ...over,
});

/** An LLM whose behaviour the test scripts; records every request it receives. */
export function scriptedLlm(fn: (req: JsonLlmRequest, call: number) => unknown | Promise<unknown>) {
  const calls: JsonLlmRequest[] = [];
  const llm: JsonLlm = {
    name: "scripted",
    completeJson: async (req) => {
      calls.push(req);
      return fn(req, calls.length);
    },
  };
  return { llm, calls };
}

/** Delegates to the offline mock but counts calls. */
export function countingLlm() {
  const inner = new MockJsonLlm();
  return scriptedLlm((req) => inner.completeJson(req));
}

export const goodClassification = (over: Record<string, unknown> = {}) => ({
  sentiment: "NEGATIVE",
  sentimentScore: -0.7,
  themes: ["Export problems"],
  featureArea: "Reports",
  explanation: "Test classification.",
  ...over,
});

/** A real classification prompt, for tests that call the provider directly. */
export const classifyPrompt = (content: string) => classifyRequest({ content, channel: "SUPPORT_TICKET", existingThemes: [] });
