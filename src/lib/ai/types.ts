export const EMBEDDING_DIMS = 1536; // matches the vector(1536) column

export type AITask = "classify" | "describe_theme" | "answer" | "report";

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
  completeJson(req: JsonLlmRequest): Promise<unknown>;
}

export interface Embedder {
  /** Stored with every vector; retrieval only compares vectors made by the same model. */
  readonly model: string;
  readonly isLive: boolean;
  /** Minimum cosine similarity for a feedback item to count as evidence in Ask LOOP. */
  readonly minSimilarity: number;
  /** Minimum cosine similarity for a neighbour to pull a new item into its theme. */
  readonly themeSimilarity: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface AIRuntime {
  provider: "mock" | "openai" | "anthropic";
  isLive: boolean;
  llmModel: string;
  llm: JsonLlm;
  embedder: Embedder;
}
