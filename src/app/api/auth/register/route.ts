import { created, parseJson, withErrors } from "@/lib/api";
<<<<<<< HEAD
import { clientIp, enforce } from "@/lib/rate-limit";
import { REGISTER_IP } from "@/lib/rate-limit-rules";
=======
import { clientIp, enforce, registerRules } from "@/lib/rate-limit";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { registerSchema } from "@/lib/validations/auth";
import { verificationRequired } from "@/lib/verification-config";
import { issueEmailCode } from "@/services/email-verification.service";
import { registerWorkspaceOwner } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req) => {
<<<<<<< HEAD
  await enforce(REGISTER_IP, clientIp(req.headers)); // before the (slow) password hashing
=======
  await enforce(registerRules(clientIp(req.headers))); // stops scripts mass-creating accounts and workspaces
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  const input = await parseJson(req, registerSchema);
  const result = await registerWorkspaceOwner(input);

  // The account exists but cannot sign in until the emailed code is entered on the verification page.
  if (!verificationRequired()) return created({ ...result, verificationRequired: false });
  const { sent, devCode } = await issueEmailCode(result.user);
  return created({ ...result, verificationRequired: true, emailSent: sent, ...(devCode ? { devCode } : {}) });
});
