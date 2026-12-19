import { ok, withAuth } from "@/lib/api";
import { listResetRequests } from "@/services/password.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("members:manage", async (ctx) => ok(await listResetRequests(ctx)));
