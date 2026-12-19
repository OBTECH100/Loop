import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { syncSource } from "@/services/review-source.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAuth("feedback:write", async (ctx, _req, params) => ok(await syncSource(ctx, idParamSchema.parse(params.id))));
