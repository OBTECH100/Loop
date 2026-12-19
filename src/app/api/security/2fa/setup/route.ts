import { ok, withAuth } from "@/lib/api";
import { limitSecurity } from "@/lib/security-limit";
import { beginTwoFactorSetup } from "@/services/two-factor.service";

export const dynamic = "force-dynamic";

// Every role may protect its own account.
export const POST = withAuth("workspace:read", async (ctx) => {
  await limitSecurity(ctx.userId);
  return ok(await beginTwoFactorSetup(ctx));
});
