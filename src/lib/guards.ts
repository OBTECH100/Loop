import { redirect } from "next/navigation";
import { getAuthContext, type AuthContext } from "@/lib/session";
import { can, type Permission } from "@/lib/permissions";

/** For server-rendered pages: signed-out users go to /login; missing permission goes to /dashboard. */
export async function requirePageContext(permission?: Permission): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  if (permission && !can(ctx.role, permission)) redirect("/dashboard");
  return ctx;
}
