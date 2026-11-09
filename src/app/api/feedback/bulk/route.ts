import { ok, parseJson, withAuth } from "@/lib/api";
import { bulkFeedbackSchema } from "@/lib/validations/feedback";
import { bulkFeedback } from "@/services/feedback.service";

export const dynamic = "force-dynamic";

export const POST = withAuth("feedback:write", async (ctx, req) => ok(await bulkFeedback(ctx, await parseJson(req, bulkFeedbackSchema))));
