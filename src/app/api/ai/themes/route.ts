import { ok, parseQuery, withAuth } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { listThemesWithStats } from "@/services/theme.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("themes:read", async (ctx, req) => ok(await listThemesWithStats(ctx, parseQuery(req, analyticsQuerySchema))));
