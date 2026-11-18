import { created, ok, parseJson, parseQuery, withAuth } from "@/lib/api";
import { hit } from "@/lib/rate-limit";
import { INLINE_CLASSIFY } from "@/lib/rate-limit-rules";
import { createFeedbackSchema, listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { classifyOne } from "@/services/classification.service";
import { createFeedback, getFeedback, listFeedback } from "@/services/feedback.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("feedback:read", async (ctx, req) => ok(await listFeedback(ctx, parseQuery(req, listFeedbackQuerySchema))));

export const POST = withAuth("feedback:write", async (ctx, req) => {
  const input = await parseJson(req, createFeedbackSchema);
  const feedback = await createFeedback(ctx, input);
  // Best effort: saving the feedback must never fail because the AI did. If classification fails or no provider
  // is configured, the item stays in the queue (PENDING/FAILED) and is retried by the worker or a manual run.
  try {
    // Over the hourly limit the item is still saved; it just waits in the queue instead of being classified now.
    if (!(await hit(INLINE_CLASSIFY, ctx.userId)).allowed) return created(feedback);
    await classifyOne(ctx.workspaceId, feedback.id);
    return created(await getFeedback(ctx, feedback.id));
  } catch (err) {
    console.warn("[feedback] inline classification skipped:", err instanceof Error ? err.name : "error");
    return created(feedback);
  }
});
