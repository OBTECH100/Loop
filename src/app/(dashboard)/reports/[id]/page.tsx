import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { PrintButton } from "@/components/reports/print-button";
import { ReportView } from "@/components/reports/report-view";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { getReport } from "@/services/report.service";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: { id: string } }) {
  const ctx = await requirePageContext("reports:read");
  const report = await getReport(ctx, params.id.slice(0, 64)).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  return (
    <>
      <Link href="/reports" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink print:hidden">
        <ArrowLeft size={15} aria-hidden="true" />
        All reports
      </Link>
      <PageHeader
        title={report.title}
        description={`Generated ${report.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}${report.createdBy ? ` by ${report.createdBy}` : ""}.`}
        action={
          <div className="flex gap-2 print:hidden">
            <a href={`/api/reports/${report.id}/export`} download className={buttonClass("primary")}>
              <Download size={16} aria-hidden="true" />
              Download PDF
            </a>
            <PrintButton />
          </div>
        }
      />
      <ReportView content={report.content} />
    </>
  );
}
