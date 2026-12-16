import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { similarTo } from "@/services/similar.service";

export const dynamic = "force-dynamic";

/** Feedback in the same workspace that says something similar, from the item's stored embedding (no AI call). */
export const GET = withAuth("feedback:read", async (ctx, _req, params) => ok(await similarTo(ctx, idParamSchema.parse(params.id))));
