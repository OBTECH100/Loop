<<<<<<< HEAD
import { created, ok, parseJson, parseQuery, withAuth } from "@/lib/api";
import { enforce } from "@/lib/rate-limit";
import { REPORT_CREATE } from "@/lib/rate-limit-rules";
import { reportInputSchema } from "@/lib/validations/analytics";
import { z } from "zod";
import { generateReport, listReports } from "@/services/report.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const GET = withAuth("reports:read", async (ctx, req) => {
  const { page, pageSize } = parseQuery(req, listQuery);
  return ok(await listReports(ctx, page, pageSize));
});

/** Body: { range?: "7d"|"30d"|"90d", from?, to?, title? }. Statistics are calculated in code; the AI writes the narrative. */
export const POST = withAuth("reports:create", async (ctx, req) => {
  await enforce(REPORT_CREATE, ctx.userId);
  return created(await generateReport(ctx, await parseJson(req, reportInputSchema)));
});
=======
import { created, ok, parseJson, withAuth } from "@/lib/api";
import { reportInputSchema } from "@/lib/validations/reports";
import { createReport, listReports } from "@/services/report.service";

export const dynamic = "force-dynamic";

export const GET = withAuth("reports:read", async (ctx) => ok(await listReports(ctx)));
// The server rebuilds the report from the database; it never trusts report content sent by the browser.
export const POST = withAuth("reports:create", async (ctx, req) =>
  created(await createReport(ctx, await parseJson(req, reportInputSchema))),
);
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
