import { ok, parseJson, withAuth } from "@/lib/api";
import { idParamSchema, updateMemberSchema } from "@/lib/validations/workspace";
import { changeMemberRole, removeMember } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const PATCH = withAuth("members:manage", async (ctx, req, params) => {
  const id = idParamSchema.parse(params.id);
  const { role } = await parseJson(req, updateMemberSchema);
  return ok(await changeMemberRole(ctx, id, role));
});

export const DELETE = withAuth("members:manage", async (ctx, _req, params) => {
  await removeMember(ctx, idParamSchema.parse(params.id));
  return ok({ removed: true });
});
