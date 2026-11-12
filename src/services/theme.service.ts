import { Prisma, type Channel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notFound } from "@/lib/errors";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";
import { DAY, classifyTrend, resolvePeriod } from "@/lib/analytics-period";

const channelSql = (c?: Channel) => (c ? Prisma.sql`AND f."channel" = ${c}::"Channel"` : Prisma.empty);

interface Agg {
  id: string;
  name: string;
  description: string | null;
  count: number;
  positive: number;
  neutral: number;
  negative: number;
}

/** Every theme in the workspace (including quiet ones) with its sentiment split inside [start, end). */
async function aggregate(ws: string, start: Date, end: Date, channel?: Channel): Promise<Agg[]> {
  return prisma.$queryRaw<Agg[]>`
    SELECT t.id, t.name, t.description,
      count(f.id)::int AS count,
      (count(f.id) FILTER (WHERE f.sentiment = 'POSITIVE'))::int AS positive,
      (count(f.id) FILTER (WHERE f.sentiment = 'NEUTRAL'))::int AS neutral,
      (count(f.id) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative
    FROM "Theme" t
    LEFT JOIN "FeedbackTheme" ft ON ft."themeId" = t.id AND ft."workspaceId" = t."workspaceId"
    LEFT JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
      AND f."submittedAt" >= ${start} AND f."submittedAt" < ${end} ${channelSql(channel)}
    WHERE t."workspaceId" = ${ws}
    GROUP BY t.id, t.name, t.description
    ORDER BY count DESC, t.name ASC`;
}

export async function listThemeSummaries(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const [cur, prev] = await Promise.all([
    aggregate(ctx.workspaceId, p.start, p.end, q.channel),
    aggregate(ctx.workspaceId, p.prevStart, p.prevEnd, q.channel),
  ]);
  const prevMap = new Map(prev.map((t) => [t.id, t.count]));
  const themes = cur.map((t) => {
    const previousCount = prevMap.get(t.id) ?? 0;
    return {
      ...t,
      previousCount,
      change: t.count - previousCount,
      // Percentage change is undefined when there was nothing to compare against.
      changePct: previousCount === 0 ? null : Math.round(((t.count - previousCount) / previousCount) * 1000) / 10,
      ...classifyTrend(t.count, previousCount),
    };
  });
  return {
    period: { start: p.start.toISOString(), end: p.end.toISOString(), days: p.days },
    themes,
    stats: {
      total: themes.length,
      emerging: themes.filter((t) => t.direction === "new" || t.spike).length,
      growing: themes.filter((t) => t.direction === "up").length,
      declining: themes.filter((t) => t.direction === "down").length,
    },
  };
}

export async function getThemeDetail(ctx: AuthContext, id: string, q: AnalyticsQuery, now = new Date()) {
  const ws = ctx.workspaceId;
  const theme = await prisma.theme.findFirst({
    where: { id, workspaceId: ws },
    select: { id: true, name: true, description: true, createdAt: true },
  });
  if (!theme) throw notFound("Theme");
  const p = resolvePeriod(q, now);

  const [cur, prev, daily, channels] = await Promise.all([
    aggregate(ws, p.start, p.end, q.channel).then((r) => r.find((t) => t.id === id)),
    aggregate(ws, p.prevStart, p.prevEnd, q.channel).then((r) => r.find((t) => t.id === id)),
    prisma.$queryRaw<{ day: string; count: number; negative: number }[]>`
      SELECT to_char(date_trunc('day', f."submittedAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count,
        (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative
      FROM "FeedbackTheme" ft JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
      WHERE ft."workspaceId" = ${ws} AND ft."themeId" = ${id} AND f."submittedAt" >= ${p.start} AND f."submittedAt" < ${p.end} ${channelSql(q.channel)}
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ channel: Channel; count: number }[]>`
      SELECT f.channel, count(*)::int AS count
      FROM "FeedbackTheme" ft JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
      WHERE ft."workspaceId" = ${ws} AND ft."themeId" = ${id} AND f."submittedAt" >= ${p.start} AND f."submittedAt" < ${p.end} ${channelSql(q.channel)}
      GROUP BY f.channel ORDER BY count DESC`,
  ]);

  const byDay = new Map(daily.map((d) => [d.day, d]));
  const points = Array.from({ length: p.days }, (_, i) => {
    const date = new Date(p.start.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date, count: byDay.get(date)?.count ?? 0, negative: byDay.get(date)?.negative ?? 0 };
  });
  const count = cur?.count ?? 0;
  const previousCount = prev?.count ?? 0;
  return {
    theme: { ...theme, createdAt: theme.createdAt.toISOString() },
    period: { start: p.start.toISOString(), end: p.end.toISOString(), days: p.days },
    count,
    previousCount,
    change: count - previousCount,
    changePct: previousCount === 0 ? null : Math.round(((count - previousCount) / previousCount) * 1000) / 10,
    ...classifyTrend(count, previousCount),
    sentiment: {
      positive: cur?.positive ?? 0,
      neutral: cur?.neutral ?? 0,
      negative: cur?.negative ?? 0,
      unclassified: count - ((cur?.positive ?? 0) + (cur?.neutral ?? 0) + (cur?.negative ?? 0)),
    },
    points,
    channels,
  };
}
