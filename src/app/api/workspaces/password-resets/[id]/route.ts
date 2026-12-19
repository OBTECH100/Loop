import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { dismissResetRequest, resolveResetRequest } from "@/services/password.service";

export const dynamic = "force-dynamic";

/** Sets a temporary password. The response is the only time it is shown. */
export const POST = withAuth("members:manage", async (ctx, _req, params) =>
  ok(await resolveResetRequest(ctx, idParamSchema.parse(params.id))),
);

export const DELETE = withAuth("members:manage", async (ctx, _req, params) => {
  await dismissResetRequest(ctx, idParamSchema.parse(params.id));
  return ok({ dismissed: true });
});
