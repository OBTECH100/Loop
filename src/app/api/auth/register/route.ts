import { created, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce } from "@/lib/rate-limit";
import { REGISTER_IP } from "@/lib/rate-limit-rules";
import { registerSchema } from "@/lib/validations/auth";
import { registerWorkspaceOwner } from "@/services/workspace.service";

export const POST = withErrors(async (req) => {
  await enforce(REGISTER_IP, clientIp(req.headers)); // before the (slow) password hashing
  const input = await parseJson(req, registerSchema);
  return created(await registerWorkspaceOwner(input));
});
