import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { VolumeChart } from "@/components/analytics/charts";
import { Kpi } from "@/components/analytics/kpi";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { Card, PageHeader } from "@/components/ui/card";
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { CHANNEL_LABEL } from "@/lib/labels";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getThemeDetail } from "@/services/theme.service";
import { SentimentBar } from "@/components/analytics/sentiment-bar";

export const metadata: Metadata = { title: "Theme" };
export const dynamic = "force-dynamic";

export default async function ThemeDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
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
  );
}
