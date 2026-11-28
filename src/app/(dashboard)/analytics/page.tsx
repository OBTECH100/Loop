import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { BarChart3, Inbox, MessageSquareWarning, SmilePlus, Tags } from "lucide-react";
import { Card, EmptyState, PageHeader, SectionCard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Kpi } from "@/components/analytics/kpi";
import { AnalyticsFilters } from "@/components/analytics/analytics-filters";
import { ActivityHeatmap } from "@/components/analytics/heatmap";
import { ChannelChart, SentimentChart, SentimentOverTimeChart, ThemesChart, VolumeChart } from "@/components/analytics/charts-lazy";
import { requirePageContext } from "@/lib/guards";
import { CHANNEL_LABEL } from "@/lib/labels";
import { explorerQuerySchema } from "@/lib/validations/analytics";
import { listThemeOptions } from "@/services/feedback.service";
import { getExplorer, type Quote } from "@/services/explorer.service";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const pts = (n: number | null) => (n === null ? "—" : `${n}%`);

function QuoteList({ items, empty }: { items: Quote[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-ink-soft">{empty}</p>;
  return (
    <ul className="divide-y divide-surface-line">
      {items.map((f) => (
        <li key={f.id} className="py-3 first:pt-0 last:pb-0">
          <Link href={`/inbox/${f.id}`} className="line-clamp-2 text-sm text-ink hover:underline">
            {f.content}
          </Link>
          <p className="mt-1 text-xs text-ink-faint">
            {CHANNEL_LABEL[f.channel]} · {format(new Date(f.submittedAt), "d MMM yyyy")}
            {f.customerLabel ? ` · ${f.customerLabel}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("analytics:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = explorerQuerySchema.safeParse(flat);
  const filterError = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Those filters are not valid.");
  const query = parsed.success ? parsed.data : explorerQuerySchema.parse({});
  const [ex, themeOptions] = await Promise.all([getExplorer(ctx, query), listThemeOptions(ctx)]);
  const c = ex.current;
  const p = ex.previous;
  const pointDelta = (a: number | null, b: number | null) => (a === null || b === null ? null : Math.round((a - b) * 10) / 10);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description={`${fmt(ex.period.start)} – ${fmt(new Date(new Date(ex.period.end).getTime() - 1).toISOString())}, compared with the ${ex.period.days} days before.`}
      />
      <AnalyticsFilters
        active={{
          range: query.range,
          from: flat.from as string | undefined,
          to: flat.to as string | undefined,
          channel: query.channel,
          sentiment: query.sentiment,
          theme: query.theme,
        }}
        themes={themeOptions}
      />
      {filterError && (
        <p role="alert" className="rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          {filterError} Showing the last 30 days instead.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Feedback volume" value={c.total.toLocaleString()} delta={ex.totalChangePct} icon={Inbox} />
        <Kpi
          label="Complaints"
          value={c.negative.toLocaleString()}
          delta={p.negative === 0 ? null : Math.round(((c.negative - p.negative) / p.negative) * 1000) / 10}
          goodWhen="down"
          tone="negative"
          icon={MessageSquareWarning}
          hint="Negative feedback"
        />
        <Kpi
          label="Positive feedback"
          value={c.positive.toLocaleString()}
          delta={p.positive === 0 ? null : Math.round(((c.positive - p.positive) / p.positive) * 1000) / 10}
          goodWhen="up"
          icon={SmilePlus}
          hint="Positive feedback"
        />
        <Kpi
          label="Themes in play"
          value={ex.totalThemes.toLocaleString()}
          tone="ai"
          icon={Tags}
          hint="Themes with feedback in this view"
        />
      </div>

      {c.total === 0 ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={20} />}
            title="No feedback matches this view"
            description="Widen the date range or clear a filter to see analytics."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard title="Feedback volume trends" description="Select a day to open its feedback." className="lg:col-span-2">
              <VolumeChart points={ex.points.map((x) => ({ date: x.date, count: x.total }))} />
            </SectionCard>
            <SectionCard title="Sentiment mix">
              <SentimentChart
                data={{ positive: c.positive, neutral: c.neutral, negative: c.negative, unclassified: c.unclassified, total: c.total }}
              />
            </SectionCard>
          </div>

          <SectionCard title="Activity calendar" description="Feedback per day. Darker means busier. Select a day to open it.">
            <ActivityHeatmap points={ex.points.map((x) => ({ date: x.date, total: x.total }))} />
          </SectionCard>

          <SectionCard
            title="Sentiment over time"
            description="Daily feedback split by classified sentiment. Unclassified items are not shown."
          >
            <SentimentOverTimeChart points={ex.points} />
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard title="Channel performance" description="Volume per channel, with the negative share highlighted.">
              <ChannelChart channels={ex.channels} />
              <div className="mt-3 relative overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-ink-soft">
                    <tr>
                      <th className="py-1.5 pr-3 font-medium">Channel</th>
                      <th className="py-1.5 pr-3 text-right font-medium">Items</th>
                      <th className="py-1.5 text-right font-medium">Negative</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-line">
                    {ex.channels.map((ch) => (
                      <tr key={ch.channel}>
                        <td className="py-1.5 pr-3 text-ink">{CHANNEL_LABEL[ch.channel]}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{ch.count}</td>
                        <td className="py-1.5 text-right tabular-nums text-ink-soft">{pts(ch.negativePct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
            <SectionCard title="Theme performance" description="Top themes by mentions. Select a bar to open it.">
              {ex.themes.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-soft">No themed feedback in this view.</p>
              ) : (
                <ThemesChart themes={ex.themes.slice(0, 8)} />
              )}
            </SectionCard>
          </div>

          <SectionCard title="Date comparison" description="This period against the previous period of the same length.">
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[30rem] text-left text-sm">
                <thead className="text-xs text-ink-soft">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Metric</th>
                    <th className="py-2 pr-4 text-right font-medium">This period</th>
                    <th className="py-2 pr-4 text-right font-medium">Previous</th>
                    <th className="py-2 text-right font-medium">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-line">
                  {[
                    [
                      "Total feedback",
                      c.total,
                      p.total,
                      ex.totalChangePct === null ? "—" : `${ex.totalChangePct > 0 ? "+" : ""}${ex.totalChangePct}%`,
                    ],
                    [
                      "Negative",
                      c.negative,
                      p.negative,
                      String(c.negative - p.negative >= 0 ? `+${c.negative - p.negative}` : c.negative - p.negative),
                    ],
                    [
                      "Positive",
                      c.positive,
                      p.positive,
                      String(c.positive - p.positive >= 0 ? `+${c.positive - p.positive}` : c.positive - p.positive),
                    ],
                    [
                      "Negative share",
                      pts(c.negativePct),
                      pts(p.negativePct),
                      pointDelta(c.negativePct, p.negativePct) === null
                        ? "—"
                        : `${pointDelta(c.negativePct, p.negativePct)! > 0 ? "+" : ""}${pointDelta(c.negativePct, p.negativePct)} pts`,
                    ],
                  ].map(([m, a, b, d]) => (
                    <tr key={String(m)}>
                      <td className="py-2 pr-4 text-ink">{m}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{a}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-ink-soft">{b}</td>
                      <td className="py-2 text-right tabular-nums">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <SectionCard title="Customer complaints" description="Latest negative feedback.">
              <QuoteList items={ex.complaints} empty="No negative feedback in this view." />
            </SectionCard>
            <SectionCard title="Positive feedback" description="Latest positive feedback.">
              <QuoteList items={ex.positives} empty="No positive feedback in this view." />
            </SectionCard>
            <SectionCard title="Emerging issues" description="Themes growing against the previous period.">
              {ex.emerging.length === 0 ? (
                <p className="text-sm text-ink-soft">Nothing is growing against the previous period.</p>
              ) : (
                <ul className="space-y-3">
                  {ex.emerging.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={`/themes/${t.id}`} className="font-medium text-ink hover:underline">
                        {t.name}
                      </Link>
                      <span className="flex items-center gap-2 text-ink-soft">
                        {t.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
                        {t.direction === "new" ? "New" : `+${t.change}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
