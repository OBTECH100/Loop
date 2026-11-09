import { created, parseJson, withErrors } from "@/lib/api";
import { registerSchema } from "@/lib/validations/auth";
import { registerWorkspaceOwner } from "@/services/workspace.service";

export const POST = withErrors(async (req) => {
  const input = await parseJson(req, registerSchema);
  return created(await registerWorkspaceOwner(input));
});
