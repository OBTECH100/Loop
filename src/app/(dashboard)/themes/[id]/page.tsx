import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
<<<<<<< HEAD
import { ArrowLeft } from "lucide-react";
import { VolumeChart } from "@/components/analytics/charts";
import { Kpi } from "@/components/analytics/kpi";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
=======
import { format } from "date-fns";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Card, SectionCard } from "@/components/ui/card";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { Kpi } from "@/components/analytics/kpi";
import { SentimentChart, ThemeTrendChart } from "@/components/analytics/charts-lazy";
import { buttonClass } from "@/components/ui/button-styles";
import { DateRangePicker } from "@/components/ui/date-range";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { CHANNEL_LABEL } from "@/lib/labels";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
<<<<<<< HEAD
import { getThemeDetail } from "@/services/theme.service";
import { SentimentBar } from "@/components/analytics/sentiment-bar";
=======
import { listFeedback } from "@/services/feedback.service";
import { getThemeDetail } from "@/services/theme.service";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

export const metadata: Metadata = { title: "Theme" };
export const dynamic = "force-dynamic";

export default async function ThemeDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
<<<<<<< HEAD
  searchParams: Record<string, string | undefined>;
}) {
  const ctx = await requirePageContext("themes:read");
  const parsed = analyticsQuerySchema.safeParse({ range: searchParams.range || undefined, channel: searchParams.channel || undefined });
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
  const d = await getThemeDetail(ctx, params.id.slice(0, 64), query).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const t = d.theme;
  const classified = t.positive + t.neutral + t.negative;

  return (
    <>
      <Link href="/themes" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft size={15} aria-hidden="true" />
        All themes
      </Link>
      <PageHeader
        title={t.name}
        description={t.description ?? "No description yet."}
        action={t.spike ? <Badge className="bg-negative-50 text-negative-700">Spike</Badge> : undefined}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi
          label="Mentions this period"
          value={t.count.toLocaleString()}
          hint="First period with data"
          delta={t.previousCount === 0 ? null : Math.round(((t.count - t.previousCount) / t.previousCount) * 1000) / 10}
        />
        <Kpi label="Mentions, all time" value={t.total.toLocaleString()} hint="Across every period" />
        <Kpi
          label="Negative share"
          value={classified === 0 ? "—" : `${Math.round((t.negative / classified) * 100)}%`}
          hint="Of classified mentions"
        />
      </div>
      <Card className="mt-6 p-5">
        <h2 className="mb-4 font-medium text-ink">Mentions over time</h2>
        <VolumeChart points={d.points} />
      </Card>
      <Card className="mt-6 p-5">
        <h2 className="mb-3 font-medium text-ink">Sentiment</h2>
        <SentimentBar positive={t.positive} neutral={t.neutral} negative={t.negative} />
      </Card>
      <Card className="mt-6">
        <div className="flex items-center justify-between border-b border-surface-line px-5 py-4">
          <h2 className="font-medium text-ink">Recent feedback</h2>
          <Link href={`/inbox?theme=${t.id}`} className="text-sm font-medium text-brand-600 hover:underline">
            View all in inbox
          </Link>
        </div>
        <ul className="divide-y divide-surface-line">
          {d.recent.map((f) => (
            <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
              <div className="min-w-0 max-w-2xl">
                <Link href={`/inbox/${f.id}`} className="text-sm text-ink hover:underline">
                  {f.content}
                </Link>
                <p className="mt-1 text-xs text-ink-faint">
                  {CHANNEL_LABEL[f.channel]} · {f.submittedAt.toISOString().slice(0, 10)}
                  {f.customerLabel ? ` · ${f.customerLabel}` : ""}
                </p>
              </div>
              <SentimentBadge sentiment={f.sentiment} />
            </li>
          ))}
        </ul>
      </Card>
    </>
=======
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const ctx = await requirePageContext("themes:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = analyticsQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
  const id = params.id.slice(0, 64);
  const d = await getThemeDetail(ctx, id, query).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const related = await listFeedback(ctx, listFeedbackQuerySchema.parse({ theme: id, pageSize: "6" }));
  const maxCh = Math.max(1, ...d.channels.map((c) => c.count));

  return (
    <div className="space-y-6">
      <Link href="/themes" className="inline-flex items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft size={15} aria-hidden="true" /> All themes
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{d.theme.name}</h1>
            {d.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
            {d.direction === "new" && !d.spike && <Badge className="bg-ai-50 text-ai-700">New</Badge>}
          </div>
          <p className="mt-1 max-w-prose text-sm text-ink-soft">{d.theme.description ?? "No description yet."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/ask-loop?q=${encodeURIComponent(`Why are customers talking about ${d.theme.name}, and what should we do about it?`)}`}
            className={buttonClass("secondary", "sm")}
          >
            <Sparkles size={14} aria-hidden="true" /> Ask LOOP about this
          </Link>
          <DateRangePicker range={query.range} from={flat.from as string | undefined} to={flat.to as string | undefined} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi label="Mentions" value={d.count.toLocaleString()} delta={d.changePct} />
        <Kpi label="Previous period" value={d.previousCount.toLocaleString()} hint="Same-length period before this one" />
        <Kpi label="Negative mentions" value={d.sentiment.negative.toLocaleString()} tone="negative" hint="Classified as negative" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard title="Historical trend" description="Mentions per day in this period." className="lg:col-span-2">
          {d.count === 0 ? (
            <p className="py-10 text-center text-sm text-ink-soft">No mentions in this period.</p>
          ) : (
            <ThemeTrendChart points={d.points} />
          )}
        </SectionCard>
        <SectionCard title="Sentiment distribution">
          <SentimentChart linkSlices={false} data={{ ...d.sentiment, total: d.count }} />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard title="Channels">
          {d.channels.length === 0 ? (
            <p className="text-sm text-ink-soft">No channel data for this period.</p>
          ) : (
            <ul className="space-y-3.5">
              {d.channels.map((c) => (
                <li key={c.channel}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-ink-soft">{CHANNEL_LABEL[c.channel]}</span>
                    <span className="font-medium text-ink">{c.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-sunken">
                    <div className="h-2 rounded-full bg-brand-600" style={{ width: `${(c.count / maxCh) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-surface-line px-5 py-4">
            <h2 className="text-[15px] font-semibold text-ink">Related feedback</h2>
            <Link href={`/inbox?theme=${id}`} className="text-sm font-medium text-brand-600 hover:underline">
              View all {related.total}
            </Link>
          </div>
          <ul className="divide-y divide-surface-line">
            {related.items.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 hover:bg-surface">
                <div className="min-w-0 max-w-xl">
                  <Link href={`/inbox/${f.id}`} className="line-clamp-2 text-sm text-ink hover:underline">
                    {f.content}
                  </Link>
                  <p className="mt-1 text-xs text-ink-faint">
                    {CHANNEL_LABEL[f.channel]} · {format(f.submittedAt, "d MMM yyyy")}
                  </p>
                </div>
                <SentimentBadge sentiment={f.sentiment} />
              </li>
            ))}
            {related.items.length === 0 && (
              <li className="px-5 py-8 text-center text-sm text-ink-soft">No feedback is linked to this theme yet.</li>
            )}
          </ul>
        </Card>
      </div>
    </div>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}
