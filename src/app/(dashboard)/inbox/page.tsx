import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, SentimentBadge, StatusBadge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { AddFeedbackForm } from "@/components/inbox/add-feedback-form";
import { FeedbackActions } from "@/components/inbox/feedback-actions";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { CHANNELS, CHANNEL_LABEL, STATUSES, STATUS_LABEL } from "@/lib/labels";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { listFeedback } from "@/services/feedback.service";

export const metadata: Metadata = { title: "Feedback inbox" };
export const dynamic = "force-dynamic";

export default async function InboxPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("feedback:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = listFeedbackQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : listFeedbackQuerySchema.parse({});
  const result = await listFeedback(ctx, query);
  const canWrite = can(ctx.role, "feedback:write");

  const href = (page: number) => {
    const p = new URLSearchParams(
      Object.entries({ q: query.q, channel: query.channel, status: query.status, page: String(page) }).filter(([, v]) => v) as [
        string,
        string,
      ][],
    );
    return `/inbox?${p.toString()}`;
  };
  const filtered = !!(query.q || query.channel || query.status);

  return (
    <>
      <PageHeader
        title="Feedback inbox"
        description="Everything customers have told you, newest first."
        action={canWrite ? undefined : <Badge>Read-only access</Badge>}
      />
      {canWrite && (
        <div className="mb-5">
          <AddFeedbackForm />
        </div>
      )}

      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_11rem_9rem_auto]" role="search">
        <input
          name="q"
          defaultValue={query.q}
          placeholder="Search feedback or customer"
          aria-label="Search feedback"
          className={inputClass}
        />
        <select name="channel" defaultValue={query.channel ?? ""} aria-label="Channel" className={inputClass}>
          <option value="">All channels</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABEL[c]}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={query.status ?? ""} aria-label="Status" className={inputClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>

      <Card>
        {result.items.length === 0 ? (
          <EmptyState
            title={filtered ? "Nothing matches those filters" : "No feedback yet"}
            description={
              filtered
                ? "Try a different search or clear the filters."
                : canWrite
                  ? "Add your first piece of feedback above."
                  : "An analyst or admin needs to add feedback first."
            }
            action={
              filtered ? (
                <Link href="/inbox">
                  <Button size="sm" variant="secondary">
                    Clear filters
                  </Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-surface-line">
            {result.items.map((f) => (
              <li key={f.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 max-w-2xl">
                  <p className="text-sm text-ink">{f.content}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
                    <Badge>{CHANNEL_LABEL[f.channel]}</Badge>
                    <SentimentBadge sentiment={f.sentiment} />
                    {f.featureArea && <Badge>{f.featureArea}</Badge>}
                    {f.themes.map((t) => (
                      <Badge key={t.theme.id} className="bg-brand-50 text-brand-700">
                        {t.theme.name}
                      </Badge>
                    ))}
                    <span>
                      {format(f.submittedAt, "d MMM yyyy")}
                      {f.customerLabel ? ` · ${f.customerLabel}` : ""}
                    </span>
                  </div>
                </div>
                {canWrite ? <FeedbackActions id={f.id} status={f.status} /> : <StatusBadge status={f.status} />}
              </li>
            ))}
          </ul>
        )}
        {result.total > 0 && (
          <nav className="flex items-center justify-between border-t border-surface-line px-5 py-3 text-sm" aria-label="Pagination">
            <p className="text-ink-soft">
              Page {result.page} of {result.totalPages} · {result.total.toLocaleString()} items
            </p>
            <div className="flex gap-2">
              {result.page > 1 && (
                <Link href={href(result.page - 1)}>
                  <Button variant="secondary" size="sm">
                    Previous
                  </Button>
                </Link>
              )}
              {result.page < result.totalPages && (
                <Link href={href(result.page + 1)}>
                  <Button variant="secondary" size="sm">
                    Next
                  </Button>
                </Link>
              )}
            </div>
          </nav>
        )}
      </Card>
    </>
  );
}
