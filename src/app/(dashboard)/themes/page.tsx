import type { Metadata } from "next";
import Link from "next/link";
<<<<<<< HEAD
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { SentimentBar } from "@/components/analytics/sentiment-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { resolvePeriod } from "@/lib/analytics-period";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { listThemesWithStats } from "@/services/theme.service";
=======
import { Sparkles, Tags } from "lucide-react";
import { Card, EmptyState, PageHeader, SectionCard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Kpi } from "@/components/analytics/kpi";
import { SentimentChart, ThemesChart } from "@/components/analytics/charts-lazy";
import { ThemeCard } from "@/components/themes/theme-card";
import { ThemeMap } from "@/components/themes/theme-map";
import { Stagger, StaggerItem } from "@/components/ui/motion";
import { DateRangePicker } from "@/components/ui/date-range";
import { requirePageContext } from "@/lib/guards";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { listThemeSummaries } from "@/services/theme.service";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

export const metadata: Metadata = { title: "Themes" };
export const dynamic = "force-dynamic";

export default async function ThemesPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("themes:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = analyticsQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
<<<<<<< HEAD
  const period = resolvePeriod(query);
  const { themes } = await listThemesWithStats(ctx, query);
  const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title="Themes"
        description={`What customers keep talking about, ${day(period.start)} – ${day(new Date(period.end.getTime() - 1))}, compared with the previous ${period.days} days.`}
      />
      <AiModeNotice />
      <form method="get" role="search" aria-label="Theme filters" className="mb-5 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-ink-soft">
          Period
          <select name="range" defaultValue={query.range} className={`${inputClass} mt-1 w-36`}>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        </label>
        <label className="text-xs font-medium text-ink-soft">
          Channel
          <select name="channel" defaultValue={query.channel ?? ""} className={`${inputClass} mt-1 w-44`}>
            <option value="">All channels</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
        {can(ctx.role, "ai:run") && (
          <Link href="/settings#ai-tools" className="ml-auto text-sm font-medium text-brand-600 hover:underline">
            Update themes in Settings
          </Link>
        )}
      </form>
=======
  const { themes, stats } = await listThemeSummaries(ctx, query);

  const active = themes.filter((t) => t.count > 0);
  const sums = active.reduce(
    (a, t) => ({
      positive: a.positive + t.positive,
      neutral: a.neutral + t.neutral,
      negative: a.negative + t.negative,
      tagged: a.tagged + t.count,
    }),
    { positive: 0, neutral: 0, negative: 0, tagged: 0 },
  );
  const emerging = themes
    .filter((t) => t.direction === "new" || t.spike || (t.direction === "up" && t.change >= 2))
    .sort((a, b) => b.change - a.change)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Themes"
        description="Discover what customers are talking about."
        action={<DateRangePicker range={query.range} from={flat.from as string | undefined} to={flat.to as string | undefined} />}
      />
      {!parsed.success && (
        <p role="alert" className="rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          {parsed.error.issues[0]?.message} Showing the last 30 days instead.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Total themes" value={stats.total.toLocaleString()} icon={Tags} tone="ai" hint="Themes defined in this workspace" />
        <Kpi
          label="Emerging themes"
          value={stats.emerging.toLocaleString()}
          tone="negative"
          icon={Sparkles}
          hint="New or spiking against the previous period"
        />
        <Kpi label="Growing themes" value={stats.growing.toLocaleString()} hint="More mentions than the previous period" />
        <Kpi label="Declining themes" value={stats.declining.toLocaleString()} hint="Fewer mentions than the previous period" />
      </div>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

      {themes.length === 0 ? (
        <Card>
          <EmptyState
<<<<<<< HEAD
            title="No themes in this period"
            description="Themes are created automatically as feedback is classified. Add or import feedback, run classification from the inbox, or widen the period."
            action={
              <Link href="/inbox">
                <Button size="sm">Go to inbox</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {themes.map((t) => {
            const Icon = t.direction === "up" || t.direction === "new" ? ArrowUpRight : t.direction === "down" ? ArrowDownRight : Minus;
            return (
              <li key={t.id}>
                <Card className="flex h-full flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/themes/${t.id}`} className="font-medium text-ink hover:underline">
                      {t.name}
                    </Link>
                    {t.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
                  </div>
                  <p className="line-clamp-2 min-h-[2.5rem] text-sm text-ink-soft">{t.description ?? "No description yet."}</p>
                  <div className="flex items-end justify-between">
                    <p className="text-3xl font-semibold tracking-tight text-ink">
                      {t.count}
                      <span className="ml-1 text-sm font-normal text-ink-soft">{t.count === 1 ? "mention" : "mentions"}</span>
                    </p>
                    <p className="flex items-center gap-1 text-xs text-ink-soft">
                      <Icon size={14} aria-hidden="true" />
                      {t.direction === "new" ? "New this period" : `${t.change > 0 ? "+" : ""}${t.change} vs previous`}
                    </p>
                  </div>
                  <SentimentBar positive={t.positive} neutral={t.neutral} negative={t.negative} />
                  <Link href={`/inbox?theme=${t.id}`} className="mt-auto text-sm font-medium text-brand-600 hover:underline">
                    View feedback
                  </Link>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
=======
            icon={<Tags size={20} />}
            title="No themes yet"
            description="Themes are created by AI clustering, which arrives with the AI release. Until then, only workspaces with seeded themes show them here."
          />
        </Card>
      ) : (
        <>
          {active.length > 0 && (
            <SectionCard
              title="Theme map"
              description="Every theme at a glance. Bigger means more mentions; redder means more negative feedback."
            >
              <ThemeMap
                themes={active.map((t) => ({
                  id: t.id,
                  name: t.name,
                  count: t.count,
                  positive: t.positive,
                  neutral: t.neutral,
                  negative: t.negative,
                  spike: t.spike,
                }))}
              />
            </SectionCard>
          )}

          <section aria-labelledby="cards-h">
            <h2 id="cards-h" className="sr-only">
              Theme cards
            </h2>
            <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {themes.map((t) => (
                <StaggerItem key={t.id}>
                  <ThemeCard t={t} />
                </StaggerItem>
              ))}
            </Stagger>
          </section>

          {active.length > 0 && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <SectionCard title="Theme frequency" description="Mentions per theme. Select a bar to open it." className="lg:col-span-2">
                <ThemesChart themes={active.slice(0, 8).map((t) => ({ id: t.id, name: t.name, count: t.count, negative: t.negative }))} />
              </SectionCard>
              <SectionCard title="Sentiment across themes" description={`${sums.tagged} theme mentions in this period.`}>
                <SentimentChart
                  linkSlices={false}
                  data={{
                    positive: sums.positive,
                    neutral: sums.neutral,
                    negative: sums.negative,
                    unclassified: sums.tagged - sums.positive - sums.neutral - sums.negative,
                    total: sums.tagged,
                  }}
                />
              </SectionCard>
            </div>
          )}

          <SectionCard title="Emerging issues" description="New themes and the ones growing fastest.">
            {emerging.length === 0 ? (
              <p className="text-sm text-ink-soft">Nothing is emerging against the previous period.</p>
            ) : (
              <ul className="divide-y divide-surface-line">
                {emerging.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                    <Link href={`/themes/${t.id}`} className="font-medium text-ink hover:underline">
                      {t.name}
                    </Link>
                    <span className="flex items-center gap-2 text-ink-soft">
                      {t.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
                      {t.direction === "new" ? "New" : `+${t.change}`} · {t.count} now
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}
