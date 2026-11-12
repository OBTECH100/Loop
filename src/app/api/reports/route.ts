import { created, ok, parseJson, withAuth } from "@/lib/api";
import { reportInputSchema } from "@/lib/validations/reports";
import { createReport, listReports } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("reports:read", async (ctx) => ok(await listReports(ctx)));
// The server rebuilds the report from the database; it never trusts report content sent by the browser.
export const POST = withAuth("reports:create", async (ctx, req) =>
  created(await createReport(ctx, await parseJson(req, reportInputSchema))),
);
