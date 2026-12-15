import { ok, parseQuery, withAuth } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getInsights } from "@/services/insights.service";

export const dynamic = "force-dynamic";

/** Automatically detected findings and a ranked "what to fix first" list. Computed from the data; no AI is involved. */
export const GET = withAuth("analytics:read", async (ctx, req) => ok(await getInsights(ctx, parseQuery(req, analyticsQuerySchema))));
