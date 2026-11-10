import { ok, parseQuery, withAuth } from "@/lib/api";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { idParamSchema } from "@/lib/validations/workspace";
import { getThemeDetail } from "@/services/theme.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("themes:read", async (ctx, req, params) =>
  ok(await getThemeDetail(ctx, idParamSchema.parse(params.id), parseQuery(req, analyticsQuerySchema))),
);
