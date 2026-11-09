import { ok, parseQuery, withAuth } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getSentiment } from "@/services/analytics.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("analytics:read", async (ctx, req) => ok(await getSentiment(ctx, parseQuery(req, analyticsQuerySchema))));
