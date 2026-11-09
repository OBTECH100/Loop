import { ok, parseJson, withAuth } from "@/lib/api";
import { updateWorkspaceSchema } from "@/lib/validations/workspace";
import { getCurrentWorkspace, updateCurrentWorkspace } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("workspace:read", async (ctx) => ok(await getCurrentWorkspace(ctx)));

export const PATCH = withAuth("workspace:update", async (ctx, req) => {
  const input = await parseJson(req, updateWorkspaceSchema);
  return ok(await updateCurrentWorkspace(ctx, input));
});
