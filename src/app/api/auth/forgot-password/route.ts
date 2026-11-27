import { ok, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, forgotEmailRule, forgotIpRules, hit } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/validations/password";
import { requestPasswordResetLink } from "@/services/password-reset.service";

export const dynamic = "force-dynamic";

// Always the same answer, whether or not the email has an account, so this cannot be used to look up who uses LOOP.
export const POST = withErrors(async (req) => {
  await enforce(forgotIpRules(clientIp(req.headers))); // 10 requests an hour per device; beyond that: 429
  const { email } = await parseJson(req, forgotPasswordSchema);
  // 3 emails an hour per address, so nobody can flood someone's inbox. Over the limit looks identical to success.
  if (!(await hit(forgotEmailRule(email))).allowed) return ok({ requested: true }, 202);
  const { devResetUrl } = await requestPasswordResetLink(email, new URL(req.url).origin);
  return ok({ requested: true, ...(devResetUrl ? { devResetUrl } : {}) }, 202);
});
