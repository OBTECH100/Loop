import { ok, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, hit, RateRule } from "@/lib/rate-limit";
import { forgotPasswordSchema } from "@/lib/validations/password";
import { resendEmailVerification } from "@/services/email-verification.service";

export const dynamic = "force-dynamic";

const ipRule = (ip: string): RateRule[] => [{ scope: "verify-resend:ip", id: ip, limit: 10, windowSec: 3600 }];
const emailRule = (email: string): RateRule => ({ scope: "verify-resend:email", id: email, limit: 3, windowSec: 3600 });

// Always the same answer, so it cannot be used to discover which emails have accounts or are already confirmed.
export const POST = withErrors(async (req) => {
  await enforce(ipRule(clientIp(req.headers)));
  const { email } = await parseJson(req, forgotPasswordSchema); // same shape: { email }
  if (!(await hit(emailRule(email))).allowed) return ok({ requested: true }, 202); // 3 emails an hour per address
  const { devUrl } = await resendEmailVerification(email);
  return ok({ requested: true, ...(devUrl ? { devVerifyUrl: devUrl } : {}) }, 202);
});
