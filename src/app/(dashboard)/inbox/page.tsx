import type { Metadata } from "next";
import Link from "next/link";
import { Inbox as InboxIcon, SearchX } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button-styles";
import { AddFeedbackForm } from "@/components/inbox/add-feedback-form";
import { ClassifyButton } from "@/components/inbox/classify-button";
import { ImportPanel } from "@/components/inbox/import-panel";
import { InboxFilters } from "@/components/inbox/inbox-filters";
import { InboxList } from "@/components/inbox/inbox-list";
import { aiEnabled } from "@/lib/ai";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { countPendingClassification } from "@/services/classify.service";
import { listFeedback, listThemeOptions } from "@/services/feedback.service";

export const metadata: Metadata = { title: "Feedback Inbox" };
export const dynamic = "force-dynamic";

const iso = (d?: Date) => (d ? d.toISOString().slice(0, 10) : "");

export default async function InboxPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("feedback:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = listFeedbackQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : listFeedbackQuerySchema.parse({});
  const [result, themes] = await Promise.all([listFeedback(ctx, query), listThemeOptions(ctx)]);
  const canWrite = can(ctx.role, "feedback:write");
  const pending = can(ctx.role, "feedback:classify") && aiEnabled() ? await countPendingClassification(ctx) : 0;

  const active = {
    q: query.q,
    channel: query.channel,
    status: query.status,
    sentiment: query.sentiment,
    theme: query.theme,
    from: iso(query.from) || undefined,
    to: iso(query.to) || undefined,
  };
  const filtered = Object.values(active).some(Boolean);
  const href = (page: number) =>
    `/inbox?${new URLSearchParams([...Object.entries(active).filter(([, v]) => v), ["page", String(page)]] as [string, string][]).toString()}`;

  return (
    <>
      <PageHeader
        title="Feedback Inbox"
        description="Collect, review and manage customer feedback in one place."
        action={
          canWrite ? (
            <>
              {pending > 0 && <ClassifyButton pending={pending} />}
              <ImportPanel />
              <AddFeedbackForm />
            </>
          ) : (
            <Badge>Read-only access</Badge>
          )
        }
      />
      {!parsed.success && (
        <p role="alert" className="mb-4 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          Some filters were not valid and were ignored.
        </p>
      )}

      <InboxFilters active={active} themes={themes} />

      <Card className="overflow-hidden">
        {result.items.length === 0 ? (
          <EmptyState
            icon={filtered ? <SearchX size={20} /> : <InboxIcon size={20} />}
            title={filtered ? "Nothing matches those filters" : "No feedback yet"}
            description={
              filtered
                ? "Try different words or clear the filters."
                : canWrite
                  ? "Add feedback, import a CSV, or generate sample data to get started."
                  : "An analyst or admin needs to add feedback first."
            }
            action={
              filtered ? (
                <Link href="/inbox" className={buttonClass("secondary", "sm")}>
                  Clear filters
                </Link>
              ) : undefined
            }
          />
        ) : (
          <InboxList canWrite={canWrite} items={result.items.map((f) => ({ ...f, submittedAt: f.submittedAt.toISOString() }))} />
        )}
        {result.total > 0 && (
          <nav className="flex items-center justify-between border-t border-surface-line px-4 py-3 text-sm" aria-label="Pagination">
            <p className="text-ink-soft">
              Page {result.page} of {result.totalPages} · {result.total.toLocaleString()} {result.total === 1 ? "item" : "items"}
            </p>
            <div className="flex gap-2">
              {result.page > 1 && (
                <Link href={href(result.page - 1)} className={buttonClass("secondary", "sm")}>
                  Previous
                </Link>
              )}
              {result.page < result.totalPages && (
                <Link href={href(result.page + 1)} className={buttonClass("secondary", "sm")}>
                  Next
                </Link>
              )}
            </div>
          </nav>
        )}
      </Card>
    </>
  );
}
