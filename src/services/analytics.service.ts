import { Prisma, type Channel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";
import { DAY, classifyTrend, resolvePeriod } from "@/lib/analytics-period";

const channelSql = (c?: Channel) => (c ? Prisma.sql`AND f."channel" = ${c}::"Channel"` : Prisma.empty);
const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 1000) / 10);

async function sentimentCounts(workspaceId: string, start: Date, end: Date, channel?: Channel) {
  const groups = await prisma.feedback.groupBy({
    by: ["sentiment"],
    _count: { _all: true },
    where: { workspaceId, submittedAt: { gte: start, lt: end }, ...(channel && { channel }) },
  });
  const c = { positive: 0, neutral: 0, negative: 0, unclassified: 0 };
  for (const g of groups) {
    const n = g._count._all;
    if (g.sentiment === "POSITIVE") c.positive = n;
    else if (g.sentiment === "NEUTRAL") c.neutral = n;
    else if (g.sentiment === "NEGATIVE") c.negative = n;
    else c.unclassified = n;
  }
  return { ...c, total: c.positive + c.neutral + c.negative + c.unclassified, classified: c.positive + c.neutral + c.negative };
}

export async function getOverview(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const weekStart = new Date(now.getTime() - 7 * DAY);
  const [cur, prev, newThisWeek, channels] = await Promise.all([
    sentimentCounts(ctx.workspaceId, p.start, p.end, q.channel),
    sentimentCounts(ctx.workspaceId, p.prevStart, p.prevEnd, q.channel),
    prisma.feedback.count({
      where: { workspaceId: ctx.workspaceId, submittedAt: { gte: weekStart, lte: now }, ...(q.channel && { channel: q.channel }) },
    }),
    prisma.feedback.groupBy({
      by: ["channel"],
      _count: { _all: true },
      where: { workspaceId: ctx.workspaceId, submittedAt: { gte: p.start, lt: p.end } },
    }),
  ]);
  const negPct = pct(cur.negative, cur.classified);
  const prevNegPct = pct(prev.negative, prev.classified);
  return {
    period: { start: p.start.toISOString(), end: p.end.toISOString(), days: p.days },
    total: cur.total,
    previousTotal: prev.total,
    totalChangePct: prev.total === 0 ? null : Math.round(((cur.total - prev.total) / prev.total) * 1000) / 10,
    classified: cur.classified,
    unclassified: cur.unclassified,
    // Percentages are of CLASSIFIED feedback; null means nothing has been classified yet.
    positivePct: pct(cur.positive, cur.classified),
    negativePct: negPct,
    negativePctChangePoints: negPct === null || prevNegPct === null ? null : Math.round((negPct - prevNegPct) * 10) / 10,
    newThisWeek,
    channels: channels.map((c) => ({ channel: c.channel, count: c._count._all })).sort((a, b) => b.count - a.count),
  };
}

export async function getVolume(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const rows = await prisma.$queryRaw<{ day: string; count: number }[]>`
    SELECT to_char(date_trunc('day', f."submittedAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
    FROM "Feedback" f
    WHERE f."workspaceId" = ${ctx.workspaceId} AND f."submittedAt" >= ${p.start} AND f."submittedAt" < ${p.end} ${channelSql(q.channel)}
    GROUP BY 1 ORDER BY 1`;
  const byDay = new Map(rows.map((r) => [r.day, r.count]));
  // Fill days with no feedback so the chart shows real zeros instead of skipping them.
  const points = Array.from({ length: p.days }, (_, i) => {
    const day = new Date(p.start.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date: day, count: byDay.get(day) ?? 0 };
  });
  return { points };
}

export async function getSentiment(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const c = await sentimentCounts(ctx.workspaceId, p.start, p.end, q.channel);
  return { positive: c.positive, neutral: c.neutral, negative: c.negative, unclassified: c.unclassified, total: c.total };
}

interface ThemeRow {
  id: string;
  name: string;
  count: number;
  negative: number;
}

async function themeCounts(workspaceId: string, start: Date, end: Date, channel?: Channel): Promise<ThemeRow[]> {
  return prisma.$queryRaw<ThemeRow[]>`
    SELECT t.id, t.name, count(*)::int AS count, (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative
    FROM "FeedbackTheme" ft
    JOIN "Theme" t ON t.id = ft."themeId" AND t."workspaceId" = ft."workspaceId"
    JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
    WHERE ft."workspaceId" = ${workspaceId} AND f."submittedAt" >= ${start} AND f."submittedAt" < ${end} ${channelSql(channel)}
    GROUP BY t.id, t.name ORDER BY count DESC, t.name ASC`;
}

export async function getThemes(ctx: AuthContext, q: AnalyticsQuery, limit = 8, now = new Date()) {
  const p = resolvePeriod(q, now);
  const [cur, prev] = await Promise.all([
    themeCounts(ctx.workspaceId, p.start, p.end, q.channel),
    themeCounts(ctx.workspaceId, p.prevStart, p.prevEnd, q.channel),
  ]);
  const prevMap = new Map(prev.map((t) => [t.id, t.count]));
  const themes = cur.map((t) => {
    const previousCount = prevMap.get(t.id) ?? 0;
    return {
      id: t.id,
      name: t.name,
      count: t.count,
      negative: t.negative,
      previousCount,
      change: t.count - previousCount,
      ...classifyTrend(t.count, previousCount),
    };
  });
  return { themes: themes.slice(0, limit), totalThemes: themes.length };
}

/** Themes ranked by growth, for the "trending issues" list. */
export async function getTrends(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const { themes } = await getThemes(ctx, q, 1000, now);
  const trending = themes
    .filter((t) => t.change > 0)
    .sort((a, b) => Number(b.spike) - Number(a.spike) || b.change - a.change)
    .slice(0, 5);
  return { trending };
}
