import { prisma } from "@/lib/prisma";
import { getAIRuntime } from "@/lib/ai";
import { withRetry } from "@/lib/ai/retry";
import { countUnembedded, listUnembedded, upsertEmbedding } from "@/lib/vector";
import type { AuthContext } from "@/lib/session";

/** Generates and stores embeddings for feedback that has none from the current model. Bounded per call. */
export async function backfillEmbeddings(ctx: AuthContext, limit = 50) {
  const runtime = getAIRuntime();
  const model = runtime.embedder.model;
  const batch = await listUnembedded(prisma, ctx.workspaceId, model, limit);
  if (batch.length) {
    const vectors = await withRetry(() => runtime.embedder.embed(batch.map((b) => b.content)));
    for (let i = 0; i < batch.length; i++)
      await upsertEmbedding(prisma, { workspaceId: ctx.workspaceId, feedbackId: batch[i].id, vector: vectors[i], model });
  }
  return { embedded: batch.length, remaining: await countUnembedded(prisma, ctx.workspaceId, model), model };
}
