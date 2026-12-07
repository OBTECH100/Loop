import { z } from "zod";
import { ok, parseJson, withAuth } from "@/lib/api";
import { limitSecurity } from "@/lib/security-limit";
import { confirmTwoFactor } from "@/services/two-factor.service";

export const dynamic = "force-dynamic";

export const POST = withAuth("workspace:read", async (ctx, req) => {
  await limitSecurity(ctx.userId);
  const { code } = await parseJson(req, z.object({ code: z.string().trim().min(6).max(8) }));
  return ok(await confirmTwoFactor(ctx, code));
});
