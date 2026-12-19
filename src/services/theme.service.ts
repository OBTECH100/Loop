import { Prisma, type Channel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
<<<<<<< HEAD
import { getAIRuntime } from "@/lib/ai";
import { describeThemeRequest } from "@/lib/ai/prompts";
import { withRetry } from "@/lib/ai/retry";
import { themeDescriptionSchema } from "@/lib/ai/schemas";
import { DAY, classifyTrend, resolvePeriod } from "@/lib/analytics-period";
import { notFound } from "@/lib/errors";
import { listUnthemedWithVectors } from "@/lib/vector";
import { planThemes, replaceThemeLinks } from "@/services/theme-assignment";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";

interface StatRow {
  id: string;
  name: string;
  description: string | null;
  total: number;
  count: number;
  previousCount: number;
=======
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
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  positive: number;
  neutral: number;
  negative: number;
}

<<<<<<< HEAD
async function themeStatRows(workspaceId: string, q: AnalyticsQuery, now: Date, themeId?: string): Promise<StatRow[]> {
  const p = resolvePeriod(q, now);
  const channel = q.channel ? Prisma.sql`AND f."channel" = ${q.channel as Channel}::"Channel"` : Prisma.empty;
  const only = themeId ? Prisma.sql`AND t.id = ${themeId}` : Prisma.empty;
  const having = themeId ? Prisma.empty : Prisma.sql`HAVING count(f.id) > 0`;
  const inPeriod = Prisma.sql`f."submittedAt" >= ${p.start} AND f."submittedAt" < ${p.end}`;
  return prisma.$queryRaw<StatRow[]>`
    SELECT t.id, t.name, t.description,
      count(f.id)::int AS total,
      (count(f.id) FILTER (WHERE ${inPeriod}))::int AS count,
      (count(f.id) FILTER (WHERE f."submittedAt" >= ${p.prevStart} AND f."submittedAt" < ${p.prevEnd}))::int AS "previousCount",
      (count(f.id) FILTER (WHERE ${inPeriod} AND f.sentiment = 'POSITIVE'))::int AS positive,
      (count(f.id) FILTER (WHERE ${inPeriod} AND f.sentiment = 'NEUTRAL'))::int AS neutral,
      (count(f.id) FILTER (WHERE ${inPeriod} AND f.sentiment = 'NEGATIVE'))::int AS negative
    FROM "Theme" t
    LEFT JOIN "FeedbackTheme" ft ON ft."themeId" = t.id AND ft."workspaceId" = t."workspaceId"
    LEFT JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId" ${channel}
    WHERE t."workspaceId" = ${workspaceId} ${only}
    GROUP BY t.id ${having}
    ORDER BY count DESC, total DESC, t.name ASC`;
}

const withTrend = (r: StatRow) => ({ ...r, change: r.count - r.previousCount, ...classifyTrend(r.count, r.previousCount) });

export async function listThemesWithStats(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const rows = await themeStatRows(ctx.workspaceId, q, now);
  return { themes: rows.map(withTrend) };
}

export async function getThemeDetail(ctx: AuthContext, themeId: string, q: AnalyticsQuery, now = new Date()) {
  const theme = await prisma.theme.findFirst({ where: { id: themeId, workspaceId: ctx.workspaceId }, select: { id: true } });
  if (!theme) throw notFound("Theme");
  const p = resolvePeriod(q, now);
  const [stat] = await themeStatRows(ctx.workspaceId, q, now, themeId);
  const channel = q.channel ? Prisma.sql`AND f."channel" = ${q.channel as Channel}::"Channel"` : Prisma.empty;
  const days = await prisma.$queryRaw<{ day: string; count: number }[]>`
    SELECT to_char(date_trunc('day', f."submittedAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
    FROM "FeedbackTheme" ft JOIN "Feedback" f ON f.id = ft."feedbackId" AND f."workspaceId" = ft."workspaceId"
    WHERE ft."workspaceId" = ${ctx.workspaceId} AND ft."themeId" = ${themeId} AND f."submittedAt" >= ${p.start} AND f."submittedAt" < ${p.end} ${channel}
    GROUP BY 1 ORDER BY 1`;
  const byDay = new Map(days.map((d) => [d.day, d.count]));
  const points = Array.from({ length: p.days }, (_, i) => {
    const date = new Date(p.start.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date, count: byDay.get(date) ?? 0 };
  });
  const recent = await prisma.feedback.findMany({
    where: { workspaceId: ctx.workspaceId, themes: { some: { themeId, workspaceId: ctx.workspaceId } } },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    take: 10,
    select: { id: true, content: true, channel: true, sentiment: true, customerLabel: true, submittedAt: true },
  });
  return { theme: withTrend(stat), points, recent };
}

/**
 * Housekeeping that needs no new LLM judgement about theme names:
 *  - attaches classified-but-unthemed feedback to a cluster it clearly resembles (never creates themes),
 *  - writes a one-sentence description for themes that lack one,
 *  - removes themes that no longer have any feedback.
 */
export async function runClustering(ctx: AuthContext, opts: { assignLimit?: number; describeLimit?: number } = {}) {
  const runtime = getAIRuntime();
  const model = runtime.embedder.model;
  const unthemed = await listUnthemedWithVectors(prisma, ctx.workspaceId, model, opts.assignLimit ?? 200);
  let assigned = 0;
  for (const item of unthemed) {
    const plan = await planThemes(prisma, {
      workspaceId: ctx.workspaceId,
      feedbackId: item.id,
      vector: item.vector,
      model,
      themeSimilarity: runtime.embedder.themeSimilarity,
      suggested: [],
    });
    if (!plan.existingThemeIds.length) continue;
    await prisma.$transaction((tx) => replaceThemeLinks(tx, { workspaceId: ctx.workspaceId, feedbackId: item.id }, plan.existingThemeIds));
    assigned++;
  }

  const pruned = await prisma.theme.deleteMany({ where: { workspaceId: ctx.workspaceId, feedback: { none: {} } } });

  const lacking = await prisma.theme.findMany({
    where: { workspaceId: ctx.workspaceId, description: null },
    select: { id: true, name: true },
    take: opts.describeLimit ?? 10,
  });
  let described = 0;
  const descriptionErrors: string[] = [];
  for (const t of lacking) {
    const samples = await prisma.feedback.findMany({
      where: { workspaceId: ctx.workspaceId, themes: { some: { themeId: t.id, workspaceId: ctx.workspaceId } } },
      orderBy: { submittedAt: "desc" },
      take: 8,
      select: { content: true },
    });
    try {
      const raw = await withRetry(() =>
        runtime.llm.completeJson(describeThemeRequest({ name: t.name, samples: samples.map((s) => s.content.slice(0, 300)) })),
      );
      const { description } = themeDescriptionSchema.parse(raw);
      await prisma.theme.updateMany({ where: { id: t.id, workspaceId: ctx.workspaceId }, data: { description } });
      described++;
    } catch {
      descriptionErrors.push(t.name); // keep going: one bad response should not stop the rest
    }
  }
  return { unthemedChecked: unthemed.length, assigned, pruned: pruned.count, described, descriptionFailures: descriptionErrors };
=======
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
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
}
