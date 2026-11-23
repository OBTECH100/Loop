import { ok, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, resetRules } from "@/lib/rate-limit";
import { resetPasswordSchema } from "@/lib/validations/password";
import { resetPasswordWithToken } from "@/services/password-reset.service";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req) => {
  await enforce(resetRules(clientIp(req.headers)));
  const { token, password } = await parseJson(req, resetPasswordSchema);
  await resetPasswordWithToken(token, password);
  return ok({ reset: true });
});
