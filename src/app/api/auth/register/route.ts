import { created, parseJson, withErrors } from "@/lib/api";
import { clientIp, enforce, registerRules } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validations/auth";
import { registerWorkspaceOwner } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const POST = withErrors(async (req) => {
  await enforce(registerRules(clientIp(req.headers))); // stops scripts mass-creating accounts and workspaces
  const input = await parseJson(req, registerSchema);
  return created(await registerWorkspaceOwner(input));
});
