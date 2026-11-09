import { ok, parseQuery, withAuth } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getOverview } from "@/services/analytics.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("analytics:read", async (ctx, req) => ok(await getOverview(ctx, parseQuery(req, analyticsQuerySchema))));
