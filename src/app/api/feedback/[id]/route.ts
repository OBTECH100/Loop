import { ok, parseJson, withAuth } from "@/lib/api";
import { updateFeedbackSchema } from "@/lib/validations/feedback";
import { idParamSchema } from "@/lib/validations/workspace";
import { deleteFeedback, getFeedback, updateFeedbackStatus } from "@/services/feedback.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("feedback:read", async (ctx, _req, params) => ok(await getFeedback(ctx, idParamSchema.parse(params.id))));

export const PATCH = withAuth("feedback:write", async (ctx, req, params) => {
  const { status } = await parseJson(req, updateFeedbackSchema);
  return ok(await updateFeedbackStatus(ctx, idParamSchema.parse(params.id), status));
});

export const DELETE = withAuth("feedback:write", async (ctx, _req, params) => {
  await deleteFeedback(ctx, idParamSchema.parse(params.id));
  return ok({ deleted: true });
});
