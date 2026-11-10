import { prisma } from "@/lib/prisma";
import { getAIRuntime } from "@/lib/ai";
import { answerRequest, type EvidenceItem } from "@/lib/ai/prompts";
import { withRetry } from "@/lib/ai/retry";
import { answerSchema } from "@/lib/ai/schemas";
import { AIOutputError } from "@/lib/ai/errors";
import { countEmbeddings, findSimilarFeedback } from "@/lib/vector";
import type { AuthContext } from "@/lib/session";

const TOP_K = 8;
const SNIPPET = 600;

export type AskReason = "ok" | "not_indexed" | "no_evidence" | "model_declined" | "uncited" | "unusable_answer";

export const MESSAGES: Record<Exclude<AskReason, "ok" | "model_declined">, string> = {
  not_indexed: "Your feedback has not been indexed for search yet. Run “Generate missing embeddings” in Settings, then ask again.",
  no_evidence: "I don't have enough relevant feedback to answer that. Try rephrasing, or add more feedback on this topic.",
  uncited: "I could not back that answer with specific feedback, so I am not going to guess. Try a more specific question.",
  unusable_answer: "I could not produce a reliable answer this time. Please try again.",
};

export interface AskSource {
  n: number;
  id: string;
  content: string;
  channel: string;
  sentiment: string | null;
  customerLabel: string | null;
  submittedAt: string;
  similarity: number;
  /** True when the answer actually references this item. */
  cited: boolean;
}

export interface AskResult {
  answer: string;
  grounded: boolean;
  reason: AskReason;
  sources: AskSource[];
  retrievedCount: number;
  provider: string;
  live: boolean;
}

/**
 * Retrieval-augmented answer grounded ONLY in this workspace's feedback.
 *  - Retrieval is exact cosine search scoped to the caller's workspace and the current embedding model.
 *  - If nothing relevant is found the model is not called at all.
 *  - Evidence is numbered; the answer must cite numbers; any citation that was not in the evidence is removed in code.
 *  - An answer with no valid citation is discarded rather than shown.
 * Code verifies that cited records EXIST in the evidence. It cannot verify that a record truly supports the sentence
 * it is attached to, which is why the UI always shows the sources for the reader to check.
 */
export async function askLoop(ctx: AuthContext, question: string): Promise<AskResult> {
  const runtime = getAIRuntime();
  const base = { provider: runtime.provider, live: runtime.isLive };
  const empty = (reason: Exclude<AskReason, "ok" | "model_declined">, retrievedCount = 0): AskResult => ({
    answer: MESSAGES[reason],
    grounded: false,
    reason,
    sources: [],
    retrievedCount,
    ...base,
  });

  if ((await countEmbeddings(prisma, ctx.workspaceId, runtime.embedder.model)) === 0) return empty("not_indexed");

  const [qVec] = await withRetry(() => runtime.embedder.embed([question]));
  const hits = (
    await findSimilarFeedback(prisma, { workspaceId: ctx.workspaceId, vector: qVec, model: runtime.embedder.model, limit: TOP_K })
  ).filter((h) => h.similarity >= runtime.embedder.minSimilarity);
  if (hits.length === 0) return empty("no_evidence"); // no model call

  const rows = await prisma.feedback.findMany({
    where: { workspaceId: ctx.workspaceId, id: { in: hits.map((h) => h.id) } },
    select: { id: true, content: true, channel: true, sentiment: true, customerLabel: true, submittedAt: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = hits.flatMap((h) => (byId.has(h.id) ? [{ hit: h, row: byId.get(h.id)! }] : []));
  if (ordered.length === 0) return empty("no_evidence");

  const sources: AskSource[] = ordered.map(({ hit, row }, i) => ({
    n: i + 1,
    id: row.id,
    content: row.content.slice(0, SNIPPET),
    channel: row.channel,
    sentiment: row.sentiment,
    customerLabel: row.customerLabel,
    submittedAt: row.submittedAt.toISOString(),
    similarity: Math.round(hit.similarity * 1000) / 1000,
    cited: false,
  }));
  const evidence: EvidenceItem[] = sources.map((s) => ({
    n: s.n,
    content: s.content,
    channel: s.channel,
    sentiment: s.sentiment,
    date: s.submittedAt.slice(0, 10),
  }));

  let parsed;
  try {
    const raw = await withRetry(() => runtime.llm.completeJson(answerRequest({ question, evidence })));
    parsed = answerSchema.parse(raw);
  } catch (err) {
    if (err instanceof AIOutputError || (err as Error)?.name === "ZodError") return empty("unusable_answer", sources.length);
    throw err;
  }

  if (parsed.insufficientEvidence)
    return { answer: parsed.answer, grounded: false, reason: "model_declined", sources: [], retrievedCount: sources.length, ...base };

  // Keep only citations that point at real evidence; drop invented [n] markers from the text.
  const valid = new Set(sources.map((s) => s.n));
  const answer = parsed.answer
    .replace(/\s?\[(\d+)\]/g, (m, d) => (valid.has(Number(d)) ? m : ""))
    .replace(/ {2,}/g, " ")
    .trim();
  const inText = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const cited = new Set([...parsed.citations.filter((n) => valid.has(n)), ...inText]);
  if (cited.size === 0) return empty("uncited", sources.length);
  sources.forEach((s) => (s.cited = cited.has(s.n)));

  return { answer, grounded: true, reason: "ok", sources, retrievedCount: sources.length, ...base };
}
