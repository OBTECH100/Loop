import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/field";
import { Kpi } from "@/components/analytics/kpi";
import { SentimentChart, ThemesChart, VolumeChart } from "@/components/analytics/charts";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";
import { resolvePeriod } from "@/lib/analytics-period";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getOverview, getSentiment, getThemes, getTrends, getVolume } from "@/services/analytics.service";
import { listFeedback } from "@/services/feedback.service";
import { getInsights } from "@/services/insights.service";
import { InsightItem } from "@/components/analytics/insights";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const fmtDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function DashboardPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("analytics:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = analyticsQuerySchema.safeParse(flat);
  const filterError = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Those filters are not valid.");
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
  const period = resolvePeriod(query);

  const [overview, volume, sentiment, themes, trends, recent, insights] = await Promise.all([
    getOverview(ctx, query),
    getVolume(ctx, query),
    getSentiment(ctx, query),
    getThemes(ctx, query),
    getTrends(ctx, query),
    listFeedback(ctx, { page: 1, pageSize: 5, channel: query.channel }),
    getInsights(ctx, query),
  ]);
  const lastDay = (d: Date) => new Date(d.getTime() - 1);
  const maxChannel = Math.max(1, ...overview.channels.map((c) => c.count));
  const noData = overview.total === 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${fmtDay(period.start)} – ${fmtDay(lastDay(period.end))}, compared with ${fmtDay(period.prevStart)} – ${fmtDay(lastDay(period.prevEnd))}.`}
      />

      <form method="get" role="search" aria-label="Dashboard filters" className="mb-5 flex flex-wrap items-end gap-3">
        <label className="min-w-[8.5rem] flex-1 text-xs font-medium text-ink-soft sm:max-w-[11rem]">
          Period
          <select name="range" defaultValue={query.range} className={`${inputClass} mt-1`}>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        </label>
        <label className="min-w-[8.5rem] flex-1 text-xs font-medium text-ink-soft sm:max-w-[11rem]">
          Channel
          <select name="channel" defaultValue={query.channel ?? ""} className={`${inputClass} mt-1`}>
            <option value="">All channels</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-[8.5rem] flex-1 text-xs font-medium text-ink-soft sm:max-w-[11rem]">
          From (optional)
          <input type="date" name="from" defaultValue={flat.from as string | undefined} className={`${inputClass} mt-1`} />
        </label>
        <label className="min-w-[8.5rem] flex-1 text-xs font-medium text-ink-soft sm:max-w-[11rem]">
          To
          <input type="date" name="to" defaultValue={flat.to as string | undefined} className={`${inputClass} mt-1`} />
        </label>
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">
            Apply
          </Button>
          <Link href="/dashboard">
            <Button variant="ghost">Reset</Button>
          </Link>
        </div>
      </form>
      {filterError && (
        <p role="alert" className="mb-4 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          {filterError} Showing the last 30 days instead.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total feedback" value={overview.total.toLocaleString()} delta={overview.totalChangePct} />
        <Kpi
          label="Positive"
          value={overview.positivePct === null ? "—" : `${overview.positivePct}%`}
          hint={overview.positivePct === null ? "Appears once feedback is classified" : "Share of classified feedback"}
        />
        <Kpi
          label="Negative"
          value={overview.negativePct === null ? "—" : `${overview.negativePct}%`}
          delta={overview.negativePctChangePoints}
          unit="pts"
          goodWhen="down"
          hint={overview.negativePct === null ? "Appears once feedback is classified" : "No previous period to compare"}
        />
        <Kpi label="New in the last 7 days" value={overview.newThisWeek.toLocaleString()} hint="Rolling 7 days, up to now" />
      </div>
      {overview.unclassified > 0 && (
        <p className="mt-3 text-sm text-ink-soft">
          {overview.unclassified.toLocaleString()} of {overview.total.toLocaleString()} items in this period are not classified yet, so
          sentiment percentages cover the other {overview.classified.toLocaleString()}.
        </p>
      )}

      {insights.insights.length > 0 && (
        <Card className="mt-6">
          <div className="flex items-center justify-between px-5 pt-4">
            <h2 className="font-medium text-ink">Insights</h2>
            <Link href="/insights" className="text-sm font-medium text-brand-600 hover:underline">
              See all and what to fix first
            </Link>
          </div>
          <ul className="mt-1 divide-y divide-surface-line">
            {insights.insights.slice(0, 3).map((i, n) => (
              <InsightItem key={`${i.kind}-${n}`} insight={i} />
            ))}
          </ul>
        </Card>
      )}

      {noData ? (
        <Card className="mt-6">
          <EmptyState
            title="No feedback in this period"
            description="Widen the date range or clear the channel filter, or add feedback in the inbox."
            action={
              can(ctx.role, "feedback:write") ? (
                <Link href="/inbox">
                  <Button size="sm">Go to inbox</Button>
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <h2 className="mb-4 font-medium text-ink">Feedback volume</h2>
            <VolumeChart points={volume.points} />
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 font-medium text-ink">Sentiment</h2>
            <SentimentChart data={sentiment} />
          </Card>

          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium text-ink">Top themes</h2>
              <p className="flex items-center gap-3 text-xs text-ink-soft">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#C94040" }} aria-hidden="true" />
                  Negative mentions
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#2456E5" }} aria-hidden="true" />
                  Other mentions
                </span>
              </p>
            </div>
            {themes.themes.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-soft">No themes yet. Themes are created as feedback is classified.</p>
            ) : (
              <ThemesChart themes={themes.themes} />
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 font-medium text-ink">Channels</h2>
            <ul className="space-y-3">
              {overview.channels.map((c) => (
                <li key={c.channel}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-ink-soft">{CHANNEL_LABEL[c.channel]}</span>
                    <span className="font-medium text-ink">{c.count.toLocaleString()}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface">
                    <div className="h-2 rounded-full bg-brand-600" style={{ width: `${(c.count / maxChannel) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 font-medium text-ink">Trending issues</h2>
            {trends.trending.length === 0 ? (
              <p className="text-sm text-ink-soft">Nothing is growing against the previous period.</p>
            ) : (
              <ul className="space-y-3">
                {trends.trending.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 text-sm">
                    <Link href={`/inbox?theme=${t.id}`} className="font-medium text-ink hover:underline">
                      {t.name}
                    </Link>
                    <span className="flex items-center gap-2">
                      {t.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
                      <span className="text-ink-soft">{t.direction === "new" ? "New" : `+${t.change}`}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="lg:col-span-2">
            <div className="flex items-center justify-between border-b border-surface-line px-5 py-4">
              <h2 className="font-medium text-ink">Latest feedback</h2>
              <Link href="/inbox" className="text-sm font-medium text-brand-600 hover:underline">
                Open inbox
              </Link>
            </div>
            <ul className="divide-y divide-surface-line">
              {recent.items.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <Link href={`/inbox/${f.id}`} className="line-clamp-2 text-sm text-ink hover:underline">
                      {f.content}
                    </Link>
                    <p className="mt-1 text-xs text-ink-faint">
                      {CHANNEL_LABEL[f.channel]} · {format(f.submittedAt, "d MMM yyyy")}
                      {f.customerLabel ? ` · ${f.customerLabel}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0">
                    <SentimentBadge sentiment={f.sentiment} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
