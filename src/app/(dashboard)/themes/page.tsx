import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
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

export const metadata: Metadata = { title: "Themes" };
export const dynamic = "force-dynamic";

export function SentimentBar({ positive, neutral, negative }: { positive: number; neutral: number; negative: number }) {
  const total = positive + neutral + negative;
  if (total === 0) return <p className="text-xs text-ink-faint">Not classified yet</p>;
  const w = (n: number) => `${(n / total) * 100}%`;
  return (
    <div role="img" aria-label={`${positive} positive, ${neutral} neutral, ${negative} negative`}>
      <div className="flex h-2 overflow-hidden rounded-full bg-surface">
        <div style={{ width: w(positive), background: "#2F8F5B" }} />
        <div style={{ width: w(neutral), background: "#D9962B" }} />
        <div style={{ width: w(negative), background: "#C94040" }} />
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        {positive} positive · {neutral} neutral · {negative} negative
      </p>
    </div>
  );
}

export default async function ThemesPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("themes:read");
  const flat = Object.fromEntries(
    Object.entries(searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])
      .filter(([, v]) => v),
  );
  const parsed = analyticsQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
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

      {themes.length === 0 ? (
        <Card>
          <EmptyState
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
  );
}
