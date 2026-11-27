import { created, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, registerRules } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validations/auth";
import { verificationRequired } from "@/lib/verification-config";
import { issueEmailCode } from "@/services/email-verification.service";
import { registerWorkspaceOwner } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req) => {
  await enforce(registerRules(clientIp(req.headers))); // stops scripts mass-creating accounts and workspaces
  const input = await parseJson(req, registerSchema);
  const result = await registerWorkspaceOwner(input);

  // The account exists but cannot sign in until the emailed code is entered on the verification page.
  if (!verificationRequired()) return created({ ...result, verificationRequired: false });
  const { sent, devCode } = await issueEmailCode(result.user);
  return created({ ...result, verificationRequired: true, emailSent: sent, ...(devCode ? { devCode } : {}) });
});
