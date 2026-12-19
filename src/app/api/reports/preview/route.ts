import { ok, parseJson, withAuth } from "@/lib/api";
import { reportInputSchema } from "@/lib/validations/reports";
import { buildReport } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const POST = withAuth("reports:create", async (ctx, req) => ok(await buildReport(ctx, await parseJson(req, reportInputSchema))));
