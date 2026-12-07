import { z } from "zod";
import { ok, parseJson, withAuth } from "@/lib/api";
import { limitSecurity } from "@/lib/security-limit";
import { disableTwoFactor } from "@/services/two-factor.service";

export const dynamic = "force-dynamic";

export const POST = withAuth("workspace:read", async (ctx, req) => {
  await limitSecurity(ctx.userId);
  await disableTwoFactor(ctx, await parseJson(req, z.object({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(20) })));
  return ok({ disabled: true });
});
