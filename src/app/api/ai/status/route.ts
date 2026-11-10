import { ok, withAuth } from "@/lib/api";
import { getAIStatus } from "@/lib/ai";
import { prisma } from "@/lib/prisma";
import { countUnembedded } from "@/lib/vector";
import { getQueueStats } from "@/services/classification.service";

export const dynamic = "force-dynamic";

/** Which provider is active (so the UI can say "demo AI"), plus this workspace's queue and index backlog. */
export const GET = withAuth("workspace:read", async (ctx) => {
  const status = getAIStatus();
  const queue = await getQueueStats(ctx);
  const unindexed = status.configured ? await countUnembedded(prisma, ctx.workspaceId, status.embeddingModel) : null;
  return ok({ ai: status, queue, unindexed });
});
