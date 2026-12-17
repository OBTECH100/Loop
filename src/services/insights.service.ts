import { prisma } from "@/lib/prisma";
import { resolvePeriod } from "@/lib/analytics-period";
import { CHANNEL_LABEL } from "@/lib/labels";
import { ClassificationStatus, type Channel } from "@prisma/client";
import { MAX_ATTEMPTS } from "@/services/classification.service";
import { getOverview } from "@/services/analytics.service";
import { listCustomers } from "@/services/customer.service";
import { listThemesWithStats } from "@/services/theme.service";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";
import { customersQuerySchema } from "@/lib/validations/customers";

export type Severity = "high" | "medium" | "good" | "info";
export type InsightKind =
  | "spike"
  | "at_risk_customers"
  | "sentiment_shift"
  | "new_theme"
  | "hotspot_area"
  | "improving"
  | "channel_hotspot"
  | "volume_change"
  | "backlog";

export interface Insight {
  kind: InsightKind;
  severity: Severity;
  title: string;
  detail: string;
  /** Where to look at the evidence. */
  href?: string;
}

export interface Priority {
  rank: number;
  themeId: string;
  name: string;
  negative: number;
  count: number;
  previousCount: number;
  change: number;
  score: number;
  why: string;
}

/** Thresholds, in one place so they are easy to read, tune and test. */
export const RULES = {
  newThemeMinMentions: 2,
  sentimentShiftMinClassified: 10,
  sentimentShiftPoints: 10,
  sentimentShiftHighPoints: 20,
  volumeMinTotal: 10,
  volumeMinPrevious: 5,
  volumeUpPct: 50,
  volumeDownPct: -40,
  hotspotMinNegative: 3,
  hotspotMinShare: 0.4,
  channelMinNegative: 5,
  channelMinShare: 0.5,
  easingMinPrevious: 3,
  growthCap: 3,
  /** Spikes listed individually; the rest are summarised in one line so a quarter in which everything rises stays readable. */
  maxSpikesListed: 3,
} as const;

/** priority = negative mentions x (1 + growth), where growth = rise over the previous period relative to it, capped at 3. */
export function priorityScore(negative: number, change: number, previousCount: number): number {
  const growth = Math.min(RULES.growthCap, Math.max(0, change) / Math.max(1, previousCount));
  return Math.round(negative * (1 + growth) * 10) / 10;
}

const SEVERITY_ORDER: Severity[] = ["high", "medium", "good", "info"];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;

export async function getInsights(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const inPeriod = { workspaceId: ctx.workspaceId, submittedAt: { gte: p.start, lt: p.end }, ...(q.channel && { channel: q.channel }) };
  const [overview, themes, areaTotals, areaNegatives, channelNegatives, customers, pending, needsReview] = await Promise.all([
    getOverview(ctx, q, now),
    listThemesWithStats(ctx, q, now),
    prisma.feedback.groupBy({ by: ["featureArea"], _count: { _all: true }, where: { ...inPeriod, featureArea: { not: null } } }),
    prisma.feedback.groupBy({
      by: ["featureArea"],
      _count: { _all: true },
      where: { ...inPeriod, featureArea: { not: null }, sentiment: "NEGATIVE" },
    }),
    prisma.feedback.groupBy({ by: ["channel"], _count: { _all: true }, where: { ...inPeriod, sentiment: "NEGATIVE" } }),
    listCustomers(ctx, customersQuerySchema.parse({ pageSize: 100 }), now),
    prisma.feedback.count({
      where: {
        workspaceId: ctx.workspaceId,
        classificationStatus: { in: [ClassificationStatus.PENDING, ClassificationStatus.FAILED] },
        classificationAttempts: { lt: MAX_ATTEMPTS },
      },
    }),
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, classificationStatus: ClassificationStatus.NEEDS_REVIEW } }),
  ]);

  const out: Insight[] = [];
  const days = p.days;

  // 1. spikes: the biggest few individually, the rest in one line
  const spikes = themes.themes
    .filter((x) => x.spike)
    .sort((a, b) => b.change - a.change || b.count - a.count || a.name.localeCompare(b.name));
  for (const t of spikes.slice(0, RULES.maxSpikesListed)) {
    out.push({
      kind: "spike",
      severity: "high",
      title: `Spike in ${t.name}`,
      detail: `${plural(t.count, "mention")} in the last ${days} days, up from ${t.previousCount} (${signed(t.change)}).`,
      href: `/themes/${t.id}`,
    });
  }
  const moreSpikes = spikes.slice(RULES.maxSpikesListed);
  if (moreSpikes.length) {
    out.push({
      kind: "spike",
      severity: "high",
      title: `${plural(moreSpikes.length, "more theme")} also spiking`,
      detail: `${moreSpikes.map((t) => t.name).join(", ")}.`,
      href: "/themes",
    });
  }
  // 2. customers at risk (always the last 30 days, see customer-health.ts)
  const atRisk = customers.items.filter((c) => c.health === "at_risk");
  if (atRisk.length) {
    const top = atRisk
      .slice(0, 3)
      .map((c) => `${c.name} (${c.recentNegative})`)
      .join(", ");
    out.push({
      kind: "at_risk_customers",
      severity: "high",
      title: `${plural(atRisk.length, "customer")} at risk`,
      detail: `Two or more negative items in the last 30 days, more negative than positive: ${top}.`,
      href: "/customers",
    });
  }
  // 3. sentiment shift
  const shift = overview.negativePctChangePoints;
  if (
    shift !== null &&
    overview.negativePct !== null &&
    overview.classified >= RULES.sentimentShiftMinClassified &&
    Math.abs(shift) >= RULES.sentimentShiftPoints
  ) {
    const before = Math.round((overview.negativePct - shift) * 10) / 10;
    const rose = shift > 0;
    out.push({
      kind: "sentiment_shift",
      severity: rose ? (shift >= RULES.sentimentShiftHighPoints ? "high" : "medium") : "good",
      title: `Negative feedback ${rose ? "rose" : "fell"} ${Math.abs(shift)} points`,
      detail: `Now ${overview.negativePct}% of classified feedback, from ${before}% in the previous ${days} days.`,
      href: "/inbox?sentiment=NEGATIVE",
    });
  }
  // 4. new themes that are not already flagged as spikes
  for (const t of themes.themes.filter((x) => x.direction === "new" && !x.spike && x.count >= RULES.newThemeMinMentions)) {
    out.push({
      kind: "new_theme",
      severity: "medium",
      title: `New theme: ${t.name}`,
      detail: `${plural(t.count, "mention")} and none in the previous ${days} days.`,
      href: `/themes/${t.id}`,
    });
  }
  // 5. feature area with the most negative feedback
  const areaCount = new Map(areaTotals.map((a) => [a.featureArea, a._count._all]));
  const worst = [...areaNegatives].sort(
    (a, b) => b._count._all - a._count._all || String(a.featureArea).localeCompare(String(b.featureArea)),
  )[0];
  if (
    worst &&
    worst._count._all >= RULES.hotspotMinNegative &&
    worst._count._all / (areaCount.get(worst.featureArea) ?? 1) >= RULES.hotspotMinShare
  ) {
    out.push({
      kind: "hotspot_area",
      severity: "medium",
      title: `${worst.featureArea} has the most negative feedback`,
      detail: `${worst._count._all} of ${areaCount.get(worst.featureArea)} items about ${worst.featureArea} are negative.`,
      href: "/inbox?sentiment=NEGATIVE",
    });
  }
  // 6. themes that are easing
  for (const t of themes.themes.filter(
    (x) => x.direction === "down" && x.previousCount >= RULES.easingMinPrevious && x.count <= x.previousCount / 2,
  )) {
    out.push({
      kind: "improving",
      severity: "good",
      title: `Easing: ${t.name}`,
      detail: `${plural(t.count, "mention")}, down from ${t.previousCount} in the previous ${days} days.`,
      href: `/themes/${t.id}`,
    });
  }
  // 7. a channel that dominates the negative feedback
  const totalNeg = channelNegatives.reduce((n, c) => n + c._count._all, 0);
  const topChannel = [...channelNegatives].sort((a, b) => b._count._all - a._count._all)[0];
  if (topChannel && totalNeg >= RULES.channelMinNegative && topChannel._count._all / totalNeg >= RULES.channelMinShare) {
    out.push({
      kind: "channel_hotspot",
      severity: "info",
      title: `Most negative feedback arrives via ${CHANNEL_LABEL[topChannel.channel as Channel].toLowerCase()}`,
      detail: `${topChannel._count._all} of ${totalNeg} negative items (${Math.round((topChannel._count._all / totalNeg) * 100)}%).`,
      href: `/inbox?sentiment=NEGATIVE&channel=${topChannel.channel}`,
    });
  }
  // 8. big change in volume
  if (overview.totalChangePct !== null && overview.total >= RULES.volumeMinTotal && overview.previousTotal >= RULES.volumeMinPrevious) {
    if (overview.totalChangePct >= RULES.volumeUpPct)
      out.push({
        kind: "volume_change",
        severity: "medium",
        title: `Feedback volume is up ${overview.totalChangePct}%`,
        detail: `${overview.total} items, against ${overview.previousTotal} in the previous ${days} days.`,
        href: "/dashboard",
      });
    else if (overview.totalChangePct <= RULES.volumeDownPct)
      out.push({
        kind: "volume_change",
        severity: "info",
        title: `Feedback volume is down ${Math.abs(overview.totalChangePct)}%`,
        detail: `${overview.total} items, against ${overview.previousTotal} in the previous ${days} days.`,
        href: "/dashboard",
      });
  }
  // 9. work waiting for the AI
  if (pending > 0)
    out.push({
      kind: "backlog",
      severity: "info",
      title: `${plural(pending, "item")} waiting for AI classification`,
      detail: "Sentiment and theme figures cover only the classified feedback until these are processed.",
      href: "/inbox",
    });
  if (needsReview > 0)
    out.push({
      kind: "backlog",
      severity: "info",
      title: `${plural(needsReview, "item")} need a human look`,
      detail: "Automatic classification failed repeatedly for these. Open one and use Classify now.",
      href: "/inbox",
    });

  const insights = SEVERITY_ORDER.flatMap((s) => out.filter((i) => i.severity === s)); // stable within a severity

  const priorities: Priority[] = themes.themes
    .filter((t) => t.negative > 0)
    .map((t) => ({ t, score: priorityScore(t.negative, t.change, t.previousCount) }))
    .sort((a, b) => b.score - a.score || b.t.negative - a.t.negative || a.t.name.localeCompare(b.t.name))
    .slice(0, 5)
    .map(({ t, score }, i) => ({
      rank: i + 1,
      themeId: t.id,
      name: t.name,
      negative: t.negative,
      count: t.count,
      previousCount: t.previousCount,
      change: t.change,
      score,
      why: `${t.negative} of ${t.count} mentions negative; ${t.change > 0 ? `up ${t.change} on the previous period` : t.change < 0 ? `down ${Math.abs(t.change)} on the previous period` : "unchanged on the previous period"}.`,
    }));

  return { period: { start: p.start.toISOString(), end: p.end.toISOString(), days }, insights, priorities };
}
