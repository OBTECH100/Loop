import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/card";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { listReports } from "@/services/report.service";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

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
    </>
  );
}
