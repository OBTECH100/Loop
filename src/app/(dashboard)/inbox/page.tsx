import type { Metadata } from "next";
import Link from "next/link";
import { Sentiment } from "@prisma/client";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { AddFeedbackForm } from "@/components/inbox/add-feedback-form";
import { ImportPanel } from "@/components/inbox/import-panel";
import { InboxList } from "@/components/inbox/inbox-list";
import { ClassifyBanner } from "@/components/ai/classify-banner";
import { getQueueStats } from "@/services/classification.service";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { CHANNELS, CHANNEL_LABEL, SENTIMENT_LABEL, STATUSES, STATUS_LABEL } from "@/lib/labels";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { listFeedback, listThemeOptions } from "@/services/feedback.service";

export const metadata: Metadata = { title: "Feedback inbox" };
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
  const queue = can(ctx.role, "feedback:classify") ? await getQueueStats(ctx) : { pending: 0, needsReview: 0 };

  const active = {
    q: query.q,
    channel: query.channel,
    status: query.status,
    sentiment: query.sentiment,
    theme: query.theme,
    customer: query.customer,
    from: iso(query.from),
    to: iso(query.to),
  };
  const filtered = Object.values(active).some(Boolean);
  const href = (page: number) =>
    `/inbox?${new URLSearchParams([...Object.entries(active).filter(([, v]) => v), ["page", String(page)]] as [string, string][]).toString()}`;

  return (
    <>
      <PageHeader
        title="Feedback inbox"
        description="Everything customers have told you, newest first."
        action={canWrite ? undefined : <Badge>Read-only access</Badge>}
      />
      {!parsed.success && (
        <p role="alert" className="mb-4 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          Some filters were not valid and were ignored.
        </p>
      )}
      <ClassifyBanner pending={queue.pending} needsReview={queue.needsReview} />
      {canWrite && (
        <div className="mb-5 space-y-3">
          <AddFeedbackForm />
          <ImportPanel />
        </div>
      )}

      <form method="get" role="search" aria-label="Filter feedback" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <input
          name="q"
          defaultValue={query.q}
          placeholder="Search words, “phrases”, or customer"
          aria-label="Search feedback"
          className={`${inputClass} col-span-2`}
        />
        <select name="channel" defaultValue={query.channel ?? ""} aria-label="Channel" className={inputClass}>
          <option value="">All channels</option>
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABEL[c]}
            </option>
          ))}
        </select>
        <select name="sentiment" defaultValue={query.sentiment ?? ""} aria-label="Sentiment" className={inputClass}>
          <option value="">All sentiment</option>
          {Object.values(Sentiment).map((s) => (
            <option key={s} value={s}>
              {SENTIMENT_LABEL[s]}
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
        <select name="theme" defaultValue={query.theme ?? ""} aria-label="Theme" className={inputClass}>
          <option value="">{themes.length ? "All themes" : "No themes yet"}</option>
          {themes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          From
          <input type="date" name="from" defaultValue={iso(query.from)} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          To
          <input type="date" name="to" defaultValue={iso(query.to)} className={inputClass} />
        </label>
        <div className="col-span-2 flex gap-2 lg:col-span-4">
          <Button type="submit" variant="secondary">
            Apply filters
          </Button>
          {filtered && (
            <Link href="/inbox">
              <Button variant="ghost">Clear</Button>
            </Link>
          )}
        </div>
      </form>
      {query.customer && (
        <p className="mb-3 text-sm text-ink-soft">
          Showing feedback from <strong className="text-ink">{query.customer}</strong>.{" "}
          <Link href="/inbox" className="font-medium text-brand-600 hover:underline">
            Show everyone
          </Link>
        </p>
      )}


      <Card>
        {result.items.length === 0 ? (
          <EmptyState
            title={filtered ? "Nothing matches those filters" : "No feedback yet"}
            description={
              filtered
                ? "Try different words or clear the filters."
                : canWrite
                  ? "Add feedback, import a CSV, or generate sample data above."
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
          <InboxList canWrite={canWrite} items={result.items.map((f) => ({ ...f, submittedAt: f.submittedAt.toISOString() }))} />
        )}
        {result.total > 0 && (
          <nav className="flex items-center justify-between border-t border-surface-line px-5 py-3 text-sm" aria-label="Pagination">
            <p className="text-ink-soft">
              Page {result.page} of {result.totalPages} · {result.total.toLocaleString()} {result.total === 1 ? "item" : "items"}
            </p>
            <a
              href={`/api/feedback/export?${new URLSearchParams(Object.entries(active).filter(([, v]) => v) as [string, string][]).toString()}`}
              download
              className="text-sm font-medium text-brand-600 hover:underline"
            >
              Export {result.total.toLocaleString()} as CSV
            </a>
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
