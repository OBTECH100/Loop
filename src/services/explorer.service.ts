import { Prisma, type Channel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import type { ExplorerQuery } from "@/lib/validations/analytics";
import { DAY, classifyTrend, resolvePeriod } from "@/lib/analytics-period";

const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n / d) * 1000) / 10);

/** Shared WHERE fragment so every number on the Analytics page answers the same filters. */
function cond(workspaceId: string, start: Date, end: Date, q: ExplorerQuery) {
  return Prisma.sql`f."workspaceId" = ${workspaceId} AND f."submittedAt" >= ${start} AND f."submittedAt" < ${end}
    ${q.channel ? Prisma.sql`AND f."channel" = ${q.channel}::"Channel"` : Prisma.empty}
    ${q.sentiment ? Prisma.sql`AND f."sentiment" = ${q.sentiment}::"Sentiment"` : Prisma.empty}
    ${
      q.theme
        ? Prisma.sql`AND EXISTS (SELECT 1 FROM "FeedbackTheme" x WHERE x."feedbackId" = f.id AND x."workspaceId" = f."workspaceId" AND x."themeId" = ${q.theme})`
        : Prisma.empty
    }`;
}

interface Totals {
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  unclassified: number;
}

async function totals(ws: string, start: Date, end: Date, q: ExplorerQuery): Promise<Totals> {
  const [r] = await prisma.$queryRaw<Totals[]>`
    SELECT count(*)::int AS total,
      (count(*) FILTER (WHERE f.sentiment = 'POSITIVE'))::int AS positive,
      (count(*) FILTER (WHERE f.sentiment = 'NEUTRAL'))::int AS neutral,
      (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative,
      (count(*) FILTER (WHERE f.sentiment IS NULL))::int AS unclassified
    FROM "Feedback" f WHERE ${cond(ws, start, end, q)}`;
  return r ?? { total: 0, positive: 0, neutral: 0, negative: 0, unclassified: 0 };
}

interface ThemeAgg {
  id: string;
  name: string;
  count: number;
  negative: number;
}
async function themeAgg(ws: string, start: Date, end: Date, q: ExplorerQuery): Promise<ThemeAgg[]> {
  return prisma.$queryRaw<ThemeAgg[]>`
    SELECT t.id, t.name, count(*)::int AS count, (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative
    FROM "FeedbackTheme" ft
    JOIN "Theme" t ON t.id = ft."themeId" AND t."workspaceId" = ft."workspaceId"
    JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
    WHERE ${cond(ws, start, end, q)}
    GROUP BY t.id, t.name ORDER BY count DESC, t.name ASC`;
}

const quoteSelect = {
  id: true,
  content: true,
  channel: true,
  customerLabel: true,
  submittedAt: true,
  themes: { select: { theme: { select: { id: true, name: true } } }, take: 2 },
} satisfies Prisma.FeedbackSelect;

function prismaWhere(ws: string, start: Date, end: Date, q: ExplorerQuery): Prisma.FeedbackWhereInput {
  return {
    workspaceId: ws,
    submittedAt: { gte: start, lt: end },
    ...(q.channel && { channel: q.channel }),
    ...(q.theme && { themes: { some: { themeId: q.theme, workspaceId: ws } } }),
  };
}

export async function getExplorer(ctx: AuthContext, q: ExplorerQuery, now = new Date()) {
  const ws = ctx.workspaceId;
  const p = resolvePeriod(q, now);

  const [cur, prev, daily, channels, themesCur, themesPrev, complaints, positives] = await Promise.all([
    totals(ws, p.start, p.end, q),
    totals(ws, p.prevStart, p.prevEnd, q),
    prisma.$queryRaw<{ day: string; total: number; positive: number; neutral: number; negative: number }[]>`
      SELECT to_char(date_trunc('day', f."submittedAt"), 'YYYY-MM-DD') AS day, count(*)::int AS total,
        (count(*) FILTER (WHERE f.sentiment = 'POSITIVE'))::int AS positive,
        (count(*) FILTER (WHERE f.sentiment = 'NEUTRAL'))::int AS neutral,
        (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative
      FROM "Feedback" f WHERE ${cond(ws, p.start, p.end, q)} GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ channel: Channel; count: number; positive: number; negative: number; classified: number }[]>`
      SELECT f.channel, count(*)::int AS count,
        (count(*) FILTER (WHERE f.sentiment = 'POSITIVE'))::int AS positive,
        (count(*) FILTER (WHERE f.sentiment = 'NEGATIVE'))::int AS negative,
        (count(*) FILTER (WHERE f.sentiment IS NOT NULL))::int AS classified
      FROM "Feedback" f WHERE ${cond(ws, p.start, p.end, q)} GROUP BY f.channel ORDER BY count DESC`,
    themeAgg(ws, p.start, p.end, q),
    themeAgg(ws, p.prevStart, p.prevEnd, q),
    // A sentiment filter that excludes negative (or positive) feedback must empty that list, not bypass the filter.
    q.sentiment && q.sentiment !== "NEGATIVE"
      ? Promise.resolve([])
      : prisma.feedback.findMany({
          where: { ...prismaWhere(ws, p.start, p.end, q), sentiment: "NEGATIVE" },
          select: quoteSelect,
          orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
          take: 5,
        }),
    q.sentiment && q.sentiment !== "POSITIVE"
      ? Promise.resolve([])
      : prisma.feedback.findMany({
          where: { ...prismaWhere(ws, p.start, p.end, q), sentiment: "POSITIVE" },
          select: quoteSelect,
          orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
          take: 5,
        }),
  ]);

  const byDay = new Map(daily.map((d) => [d.day, d]));
  const points = Array.from({ length: p.days }, (_, i) => {
    const date = new Date(p.start.getTime() + i * DAY).toISOString().slice(0, 10);
    const d = byDay.get(date);
    return { date, total: d?.total ?? 0, positive: d?.positive ?? 0, neutral: d?.neutral ?? 0, negative: d?.negative ?? 0 };
  });

  const prevMap = new Map(themesPrev.map((t) => [t.id, t.count]));
  const themes = themesCur.map((t) => {
    const previousCount = prevMap.get(t.id) ?? 0;
    return { ...t, previousCount, change: t.count - previousCount, ...classifyTrend(t.count, previousCount) };
  });
  const emerging = themes
    .filter((t) => t.change > 0)
    .sort((a, b) => Number(b.spike) - Number(a.spike) || b.change - a.change)
    .slice(0, 5);

  const curClassified = cur.positive + cur.neutral + cur.negative;
  const prevClassified = prev.positive + prev.neutral + prev.negative;
  return {
    period: {
      start: p.start.toISOString(),
      end: p.end.toISOString(),
      prevStart: p.prevStart.toISOString(),
      prevEnd: p.prevEnd.toISOString(),
      days: p.days,
    },
    current: {
      ...cur,
      classified: curClassified,
      positivePct: pct(cur.positive, curClassified),
      negativePct: pct(cur.negative, curClassified),
    },
    previous: {
      ...prev,
      classified: prevClassified,
      positivePct: pct(prev.positive, prevClassified),
      negativePct: pct(prev.negative, prevClassified),
    },
    totalChangePct: prev.total === 0 ? null : Math.round(((cur.total - prev.total) / prev.total) * 1000) / 10,
    points,
    channels: channels.map((c) => ({ ...c, negativePct: pct(c.negative, c.classified) })),
    themes: themes.slice(0, 10),
    totalThemes: themes.length,
    emerging,
    complaints: complaints.map(toQuote),
    positives: positives.map(toQuote),
  };
}

type QuoteRow = Prisma.FeedbackGetPayload<{ select: typeof quoteSelect }>;
export const toQuote = (f: QuoteRow) => ({
  id: f.id,
  content: f.content,
  channel: f.channel,
  customerLabel: f.customerLabel,
  submittedAt: f.submittedAt.toISOString(),
  themes: f.themes.map((t) => t.theme.name),
});
export type Quote = ReturnType<typeof toQuote>;
export type Explorer = Awaited<ReturnType<typeof getExplorer>>;
