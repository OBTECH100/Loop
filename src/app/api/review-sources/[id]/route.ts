import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { removeSource } from "@/services/review-source.service";

export const dynamic = "force-dynamic";

/** Disconnects the app. Reviews already imported stay in the inbox. */
export const DELETE = withAuth("feedback:write", async (ctx, _req, params) => {
  await removeSource(ctx, idParamSchema.parse(params.id));
  return ok({ deleted: true });
});
