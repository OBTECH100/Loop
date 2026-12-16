import { getAIRuntime } from "@/lib/ai";
import { notFound } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { findSimilarFeedback, getEmbedding } from "@/lib/vector";
import type { AuthContext } from "@/lib/session";

const CANDIDATES = 20;

/** Provider-specific similarity scales differ (Gemini's baseline is higher than OpenAI's), so use the provider's own thresholds. */
function thresholds() {
  try {
    const e = getAIRuntime().embedder;
    return { min: e.minSimilarity, close: e.themeSimilarity };
  } catch {
    return { min: 0.25, close: 0.6 };
  }
}

/**
 * Other feedback in the SAME workspace that says something similar. Uses the vector already stored for the item (so
 * it costs no AI call) and only compares with vectors made by the same model. `veryClose` counts near-duplicates.
 */
export async function similarTo(ctx: AuthContext, feedbackId: string, limit = 5) {
  const self = await prisma.feedback.findFirst({ where: { id: feedbackId, workspaceId: ctx.workspaceId }, select: { id: true } });
  if (!self) throw notFound("Feedback");
  const emb = await getEmbedding(prisma, ctx.workspaceId, feedbackId);
  if (!emb) return { indexed: false as const, similar: [], veryClose: 0 };

  const { min, close } = thresholds();
  const hits = (
    await findSimilarFeedback(prisma, {
      workspaceId: ctx.workspaceId,
      vector: emb.vector,
      model: emb.model,
      limit: CANDIDATES,
      excludeFeedbackId: feedbackId,
    })
  ).filter((h) => h.similarity >= min);
  const top = hits.slice(0, limit);
  const rows = await prisma.feedback.findMany({
    where: { id: { in: top.map((h) => h.id) }, workspaceId: ctx.workspaceId },
    select: { id: true, content: true, channel: true, customerLabel: true, sentiment: true, submittedAt: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    indexed: true as const,
    veryClose: hits.filter((h) => h.similarity >= close).length,
    similar: top.flatMap((h) => {
      const r = byId.get(h.id);
      return r
        ? [
            {
              ...r,
              content: r.content.length > 220 ? `${r.content.slice(0, 217)}...` : r.content,
              similarity: Math.round(h.similarity * 100) / 100,
            },
          ]
        : [];
    }),
  };
}
