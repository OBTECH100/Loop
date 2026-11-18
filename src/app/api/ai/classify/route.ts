import { ok, parseOptionalJson, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { CLASSIFY_BATCH } from "@/lib/rate-limit-rules";
import { classifyBatchSchema } from "@/lib/validations/ai";
import { classifyPending } from "@/services/classification.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Works through this workspace's classification queue (oldest first). Optional body: { limit?: 1-25 }. */
export const POST = withAuth("feedback:classify", async (ctx, req) => {
  await enforce(CLASSIFY_BATCH, ctx.userId);
  const { limit } = await parseOptionalJson(req, classifyBatchSchema);
  return ok(await classifyPending(ctx.workspaceId, limit));
});
