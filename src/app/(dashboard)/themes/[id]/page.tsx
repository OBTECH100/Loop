import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Card, SectionCard } from "@/components/ui/card";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { Kpi } from "@/components/analytics/kpi";
import { SentimentChart, ThemeTrendChart } from "@/components/analytics/charts-lazy";
import { buttonClass } from "@/components/ui/button-styles";
import { DateRangePicker } from "@/components/ui/date-range";
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { CHANNEL_LABEL } from "@/lib/labels";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { listFeedback } from "@/services/feedback.service";
import { getThemeDetail } from "@/services/theme.service";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";

export const metadata: Metadata = { title: "Theme" };
export const dynamic = "force-dynamic";

export default async function ThemeDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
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
  );
}
