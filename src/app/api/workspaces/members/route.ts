import { created, ok, parseJson, withAuth } from "@/lib/api";
import { addMemberSchema } from "@/lib/validations/workspace";
import { addMember, listMembers } from "@/services/workspace.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("members:read", async (ctx) => ok(await listMembers(ctx)));

export const POST = withAuth("members:manage", async (ctx, req) => {
  const input = await parseJson(req, addMemberSchema);
  return created(await addMember(ctx, input));
});
