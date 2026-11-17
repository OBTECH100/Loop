import { ok, parseJson, withErrors } from "@/lib/api";
import { forgotPasswordSchema } from "@/lib/validations/password";
import { requestPasswordReset } from "@/services/password.service";

export const dynamic = "force-dynamic";

// Always the same answer, whether or not the email has an account, so this cannot be used to look up who uses LOOP.
export const POST = withErrors(async (req) => {
  const { email } = await parseJson(req, forgotPasswordSchema);
  await requestPasswordReset(email);
  return ok({ requested: true }, 202);
});
