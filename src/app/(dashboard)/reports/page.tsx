import type { Metadata } from "next";
<<<<<<< HEAD
import Link from "next/link";
import { format } from "date-fns";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { GenerateReportForm } from "@/components/reports/generate-form";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
=======
import { PageHeader } from "@/components/ui/card";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { listReports } from "@/services/report.service";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

<<<<<<< HEAD
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function ReportsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const ctx = await requirePageContext("reports:read");
  const page = Math.max(1, Number.parseInt(searchParams.page ?? "1", 10) || 1);
  const { items, total, totalPages } = await listReports(ctx, page);
  const canCreate = can(ctx.role, "reports:create");

  return (
    <>
      <PageHeader
        title="Voice-of-Customer reports"
        description="A written summary of what customers said over a period, with the figures and quotations behind it."
      />
      <AiModeNotice />
      {canCreate && (
        <div className="mb-6">
          <GenerateReportForm />
        </div>
      )}
      <Card>
        {items.length === 0 ? (
          <EmptyState
            title="No reports yet"
            description={
              canCreate
                ? "Generate your first report to summarise a period of feedback."
                : "An admin or analyst can generate reports. They will appear here."
            }
          />
        ) : (
          <ul className="divide-y divide-surface-line">
            {items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <Link href={`/reports/${r.id}`} className="font-medium text-ink hover:underline">
                    {r.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink-faint">
                    {day(r.periodStart)} to {day(new Date(r.periodEnd.getTime() - 1))} · created {format(r.createdAt, "d MMM yyyy")}
                    {r.createdBy ? ` by ${r.createdBy}` : ""}
                  </p>
                </div>
                <p className="text-sm text-ink-soft">
                  {r.total === null ? "Unreadable" : `${r.total} items${r.negativePct === null ? "" : ` · ${r.negativePct}% negative`}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        {total > 0 && (
          <nav className="flex items-center justify-between border-t border-surface-line px-5 py-3 text-sm" aria-label="Pagination">
            <p className="text-ink-soft">
              Page {page} of {totalPages} · {total} {total === 1 ? "report" : "reports"}
            </p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={`/reports?page=${page - 1}`}>
                  <Button variant="secondary" size="sm">
                    Previous
                  </Button>
                </Link>
              )}
              {page < totalPages && (
                <Link href={`/reports?page=${page + 1}`}>
                  <Button variant="secondary" size="sm">
                    Next
                  </Button>
                </Link>
              )}
            </div>
          </nav>
        )}
      </Card>
=======
export default async function ReportsPage() {
  const ctx = await requirePageContext("reports:read");
  const reports = await listReports(ctx);
  return (
    <>
      <PageHeader
        title="Voice-of-Customer Reports"
        description="Turn any date range into a shareable report of what customers are saying."
      />
      <ReportsWorkspace reports={reports} canCreate={can(ctx.role, "reports:create")} />
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
    </>
  );
}
