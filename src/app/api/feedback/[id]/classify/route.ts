import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { manualReclassify } from "@/services/classification.service";
import { getFeedback } from "@/services/feedback.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Manual (re)classification. Resets the retry counter, so it also rescues items stuck in NEEDS_REVIEW. */
export const POST = withAuth("feedback:classify", async (ctx, _req, params) => {
  const id = idParamSchema.parse(params.id);
  const result = await manualReclassify(ctx, id);
  return ok({ result, feedback: await getFeedback(ctx, id) });
});
