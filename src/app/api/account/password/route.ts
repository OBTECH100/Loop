import { ok, parseJson, withAuth } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validations/password";
import { changeOwnPassword } from "@/services/password.service";

export const dynamic = "force-dynamic";

// Every role may change its own password.
export const POST = withAuth("workspace:read", async (ctx, req) => {
  await changeOwnPassword(ctx, await parseJson(req, changePasswordSchema));
  return ok({ changed: true });
});
