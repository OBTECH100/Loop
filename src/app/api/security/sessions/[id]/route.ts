import { ok, withAuth } from "@/lib/api";
import { revokeSession } from "@/services/session.service";

export const dynamic = "force-dynamic";

// Own devices only: the service looks the id up within the caller's sessions.
export const DELETE = withAuth("workspace:read", async (ctx, _req, params) => {
  await revokeSession(ctx, String(params.id));
  return ok({ revoked: true });
});
