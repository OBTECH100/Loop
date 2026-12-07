import { ok, withAuth } from "@/lib/api";
import { revokeOtherSessions } from "@/services/session.service";

export const dynamic = "force-dynamic";

export const POST = withAuth("workspace:read", async (ctx) => ok({ revoked: await revokeOtherSessions(ctx) }));
