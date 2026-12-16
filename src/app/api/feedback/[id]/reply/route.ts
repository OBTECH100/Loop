import { ok, parseJson, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { REPLY_DRAFT } from "@/lib/rate-limit-rules";
import { replyBodySchema } from "@/lib/validations/feedback";
import { idParamSchema } from "@/lib/validations/workspace";
import { draftReply } from "@/services/reply.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Drafts (never sends) a reply to the customer who left this feedback. */
export const POST = withAuth("feedback:write", async (ctx, req, params) => {
  await enforce(REPLY_DRAFT, ctx.userId);
  const id = idParamSchema.parse(params.id);
  const { tone } = await parseJson(req, replyBodySchema);
  return ok(await draftReply(ctx, id, tone));
});
