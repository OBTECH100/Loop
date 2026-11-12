import { ok, withAuth } from "@/lib/api";
import { idParamSchema } from "@/lib/validations/workspace";
import { getReport } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("reports:read", async (ctx, _req, params) => ok(await getReport(ctx, idParamSchema.parse(params.id))));
