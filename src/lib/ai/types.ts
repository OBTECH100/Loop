export const EMBEDDING_DIMS = 1536; // matches the vector(1536) column

/** Running totals of what a live provider reported, for cost visibility (used by `npm run ai:check`). */
export interface Usage {
  requests: number;
  promptTokens: number;
  completionTokens: number;
}

export type AITask = "classify" | "describe_theme" | "answer" | "report" | "reply";

export interface JsonLlmRequest {
  task: AITask;
  system: string;
  /** Prompt text sent to live providers. */
  user: string;
  /** The same data, structured. Only the offline mock reads this; live providers ignore it. */
  input: unknown;
}

/** Returns parsed-but-UNVALIDATED JSON. Callers validate with Zod before using anything. */
export interface JsonLlm {
  readonly name: string;
  readonly usage?: Usage;
  completeJson(req: JsonLlmRequest): Promise<unknown>;
}

export interface Embedder {
  /** Stored with every vector; retrieval only compares vectors made by the same model. */
  readonly model: string;
  readonly isLive: boolean;
  readonly usage?: Usage;
  /** Minimum cosine similarity for a feedback item to count as evidence in Ask LOOP. */
  readonly minSimilarity: number;
  /** Minimum cosine similarity for a neighbour to pull a new item into its theme. */
  readonly themeSimilarity: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface AIRuntime {
  provider: "mock" | "openai" | "anthropic" | "gemini";
  isLive: boolean;
  /** Most items one request should classify. Rate-limited (free-tier) providers use a small number so a request fits the host's time limit. */
  maxBatch: number;
  /** Shown in the UI when the provider has a data-use caveat worth knowing about. */
  dataNotice?: string;
  llmModel: string;
  llm: JsonLlm;
  embedder: Embedder;
}
