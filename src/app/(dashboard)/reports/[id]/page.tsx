import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/reports/print-button";
import { ReportDocument } from "@/components/reports/report-document";
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { getReport } from "@/services/report.service";

export const metadata: Metadata = { title: "Report" };
export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: { id: string } }) {
  const ctx = await requirePageContext("reports:read");
  const r = await getReport(ctx, params.id.slice(0, 64)).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/reports" className="inline-flex items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink">
          <ArrowLeft size={15} aria-hidden="true" /> All reports
        </Link>
        <PrintButton />
      </div>
      <ReportDocument title={r.title} content={r.content} createdAt={r.createdAt} author={r.createdBy} />
    </div>
  );
}
