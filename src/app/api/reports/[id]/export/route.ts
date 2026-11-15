import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api";
import { renderReportPdf } from "@/lib/reports/pdf";
import { slugify } from "@/lib/utils";
import { idParamSchema } from "@/lib/validations/workspace";
import { getReport } from "@/services/report.service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Streams the saved report as a PDF. Scoped to the caller's workspace like every other read. */
export const GET = withAuth("reports:read", async (ctx, _req, params) => {
  const report = await getReport(ctx, idParamSchema.parse(params.id));
  const bytes = await renderReportPdf(report);
  const name = `loop-${slugify(report.title)}-${report.createdAt.toISOString().slice(0, 10)}.pdf`;
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
});
