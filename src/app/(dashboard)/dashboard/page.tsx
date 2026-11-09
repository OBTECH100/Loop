import type { Metadata } from "next";
import Link from "next/link";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SentimentBadge } from "@/components/ui/badge";
import { requirePageContext } from "@/lib/guards";
import { CHANNEL_LABEL } from "@/lib/labels";
import { listFeedback, getWorkspaceFeedbackSummary } from "@/services/feedback.service";
import { can } from "@/lib/permissions";
import { format } from "date-fns";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await requirePageContext();
  const [summary, recent] = await Promise.all([getWorkspaceFeedbackSummary(ctx), listFeedback(ctx, { page: 1, pageSize: 5 })]);
  const stats = [
    { label: "Total feedback", value: summary.total },
    { label: "Waiting for review", value: summary.newCount },
    { label: "Received in the last 7 days", value: summary.thisWeek },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="A live count of your workspace’s feedback. Charts, themes and trends arrive with the analytics release."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-sm text-ink-soft">{s.label}</p>
            <p className="mt-2 text-3xl font-semibold text-ink">{s.value.toLocaleString()}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-surface-line px-5 py-4">
          <h2 className="font-medium text-ink">Latest feedback</h2>
          <Link href="/inbox" className="text-sm font-medium text-brand-600 hover:underline">
            Open inbox
          </Link>
        </div>
        {recent.items.length === 0 ? (
          <EmptyState
            title="No feedback yet"
            description="Add your first piece of customer feedback to see it here."
            action={
              can(ctx.role, "feedback:write") ? (
                <Link href="/inbox">
                  <Button size="sm">Add feedback</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-surface-line">
            {recent.items.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0 max-w-2xl">
                  <p className="line-clamp-2 text-sm text-ink">{f.content}</p>
                  <p className="mt-1 text-xs text-ink-faint">
                    {CHANNEL_LABEL[f.channel]} · {format(f.submittedAt, "d MMM yyyy")}
                    {f.customerLabel ? ` · ${f.customerLabel}` : ""}
                  </p>
                </div>
                <SentimentBadge sentiment={f.sentiment} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
