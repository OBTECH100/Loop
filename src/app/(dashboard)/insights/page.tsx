import type { Metadata } from "next";
import Link from "next/link";
import { InsightItem, PriorityList } from "@/components/analytics/insights";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { requirePageContext } from "@/lib/guards";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getInsights, RULES } from "@/services/insights.service";

export const metadata: Metadata = { title: "Insights" };
export const dynamic = "force-dynamic";

const RANGES = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
] as const;

export default async function InsightsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const ctx = await requirePageContext("analytics:read");
  const parsed = analyticsQuerySchema.safeParse({ range: searchParams.range || undefined });
  const query = parsed.success ? parsed.data : analyticsQuerySchema.parse({});
  const { insights, priorities, period } = await getInsights(ctx, query);

  return (
    <>
      <PageHeader
        title="Insights"
        description={`What changed in the last ${period.days} days compared with the ${period.days} before, and what to fix first.`}
      />
      <nav aria-label="Period" className="mb-5 flex gap-2">
        {RANGES.map(([value, label]) => (
          <Link
            key={value}
            href={`/insights?range=${value}`}
            aria-current={query.range === value ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm ${query.range === value ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-surface-line bg-surface-card text-ink-soft hover:text-ink"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {insights.length === 0 && priorities.length === 0 ? (
        <Card>
          <EmptyState
            title="Not enough feedback to find patterns yet"
            description="Insights appear as feedback arrives and is classified. Add or import some feedback to get started."
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="fix-first">
            <h2 id="fix-first" className="mb-2 text-sm font-medium text-ink">
              What to fix first
            </h2>
            <Card>
              {priorities.length === 0 ? (
                <EmptyState title="Nothing negative to prioritise" description="No theme has negative feedback in this period." />
              ) : (
                <PriorityList priorities={priorities} />
              )}
              <details className="border-t border-surface-line px-5 py-3 text-sm text-ink-soft">
                <summary className="cursor-pointer font-medium text-ink">How is this calculated?</summary>
                <p className="mt-2">
                  Each theme scores <strong>negative mentions × (1 + growth)</strong>. Growth is how much the theme rose compared with the
                  previous period, relative to that period (at least 1), and is capped at {RULES.growthCap}, so a theme can score at most
                  four times its negative mentions. Themes that are shrinking get no bonus. It is a simple, visible rule, not a prediction:
                  use it to start a conversation.
                </p>
              </details>
            </Card>
          </section>

          <section aria-labelledby="noticed">
            <h2 id="noticed" className="mb-2 text-sm font-medium text-ink">
              What we noticed
            </h2>
            <Card>
              {insights.length === 0 ? (
                <EmptyState title="Nothing unusual" description="No spikes, shifts or hotspots stand out in this period." />
              ) : (
                <ul className="divide-y divide-surface-line">
                  {insights.map((i, n) => (
                    <InsightItem key={`${i.kind}-${n}`} insight={i} />
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </div>
      )}
      <p className="mt-5 text-xs text-ink-faint">
        Everything on this page is calculated from your feedback with fixed rules. No AI writes it, so nothing is invented, and each item
        links to the evidence. Customer health always looks at the last 30 days.
      </p>
    </>
  );
}
