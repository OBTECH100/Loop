import { created, ok, parseJson, parseQuery, withAuth } from "@/lib/api";
import { createFeedbackSchema, listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { createFeedback, listFeedback } from "@/services/feedback.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("feedback:read", async (ctx, req) => ok(await listFeedback(ctx, parseQuery(req, listFeedbackQuerySchema))));

export const POST = withAuth("feedback:write", async (ctx, req) => {
  const input = await parseJson(req, createFeedbackSchema);
  return created(await createFeedback(ctx, input));
});
