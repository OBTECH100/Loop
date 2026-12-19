<<<<<<< HEAD
import { ZodError } from "zod";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAIRuntime } from "@/lib/ai";
import { AIConfigError, AIOutputError, AIProviderError } from "@/lib/ai/errors";
import { reportRequest } from "@/lib/ai/prompts";
import { withRetry } from "@/lib/ai/retry";
import { resolvePeriod } from "@/lib/analytics-period";
import { ApiError, badRequest, notFound } from "@/lib/errors";
import { buildComputedNarrative, buildFacts, fmtDay } from "@/lib/reports/narrative";
import {
  narrativeSchema,
  reportContentSchema,
  type Narrative,
  type Quote,
  type ReportContent,
  type ReportStats,
} from "@/lib/reports/schema";
import { verifyNarrative } from "@/lib/reports/validate";
import { getOverview, getSentiment } from "@/services/analytics.service";
import { listThemesWithStats } from "@/services/theme.service";
import type { AIRuntime } from "@/lib/ai/types";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery, ReportInput } from "@/lib/validations/analytics";

const TOP_THEMES = 8;
const MAX_COMPLAINT_QUOTES = 5;
const MAX_PRAISE_QUOTES = 3;
const QUOTE_CHARS = 400;

/** All figures in a report, calculated here from PostgreSQL. */
export async function computeReportStats(ctx: AuthContext, q: AnalyticsQuery, now: Date): Promise<ReportStats> {
  const p = resolvePeriod(q, now);
  const inPeriod = { workspaceId: ctx.workspaceId, submittedAt: { gte: p.start, lt: p.end } };
  const [overview, sentiment, themes, areaTotals, areaNegatives] = await Promise.all([
    getOverview(ctx, q, now),
    getSentiment(ctx, q, now),
    listThemesWithStats(ctx, q, now),
    prisma.feedback.groupBy({ by: ["featureArea"], _count: { _all: true }, where: { ...inPeriod, featureArea: { not: null } } }),
    prisma.feedback.groupBy({
      by: ["featureArea"],
      _count: { _all: true },
      where: { ...inPeriod, featureArea: { not: null }, sentiment: "NEGATIVE" },
    }),
  ]);

  const negByArea = new Map(areaNegatives.map((a) => [a.featureArea, a._count._all]));
  const featureAreas = areaTotals
    .map((a) => ({ area: a.featureArea as string, count: a._count._all, negative: negByArea.get(a.featureArea) ?? 0 }))
    .sort((a, b) => b.negative - a.negative || b.count - a.count || a.area.localeCompare(b.area))
    .slice(0, 6);

  const topThemes = themes.themes.slice(0, TOP_THEMES).map((t) => ({
    id: t.id,
    name: t.name,
    count: t.count,
    previousCount: t.previousCount,
    change: t.change,
    direction: t.direction,
    spike: t.spike,
    positive: t.positive,
    neutral: t.neutral,
    negative: t.negative,
  }));
  const emergingThemes = themes.themes
    .filter((t) => t.change > 0 && (t.direction === "up" || t.direction === "new"))
    .sort((a, b) => Number(b.spike) - Number(a.spike) || b.change - a.change || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((t) => t.name);

  return {
    total: overview.total,
    previousTotal: overview.previousTotal,
    totalChangePct: overview.totalChangePct,
    sentiment: {
      positive: sentiment.positive,
      neutral: sentiment.neutral,
      negative: sentiment.negative,
      unclassified: sentiment.unclassified,
      classified: overview.classified,
    },
    positivePct: overview.positivePct,
    negativePct: overview.negativePct,
    negativeChangePoints: overview.negativePctChangePoints,
    channels: overview.channels,
    topThemes,
    emergingThemes,
    featureAreas,
  };
}

interface QuoteRow {
  id: string;
  content: string;
  channel: string;
  customerLabel: string | null;
  submittedAt: Date;
  sentimentScore: number | null;
  themes: { theme: { name: string } }[];
}

/** Picks quotations from real rows: the strongest sentiment, one per theme first so a single topic does not dominate. */
function diversify(rows: QuoteRow[], max: number): Quote[] {
  const used = new Set<string>();
  const chosen: QuoteRow[] = [];
  for (const r of rows) {
    const key = r.themes[0]?.theme.name ?? "(no theme)";
    if (chosen.length < max && !used.has(key)) {
      used.add(key);
      chosen.push(r);
    }
  }
  for (const r of rows) if (chosen.length < max && !chosen.includes(r)) chosen.push(r);
  return chosen.map((r) => ({
    feedbackId: r.id,
    content: r.content.length > QUOTE_CHARS ? `${r.content.slice(0, QUOTE_CHARS - 1)}…` : r.content,
    truncated: r.content.length > QUOTE_CHARS,
    channel: r.channel,
    customerLabel: r.customerLabel,
    submittedAt: r.submittedAt.toISOString(),
    sentimentScore: r.sentimentScore,
    themes: r.themes.map((t) => t.theme.name),
  }));
}

export async function selectQuotes(ctx: AuthContext, q: AnalyticsQuery, now: Date) {
  const p = resolvePeriod(q, now);
  const select = {
    id: true,
    content: true,
    channel: true,
    customerLabel: true,
    submittedAt: true,
    sentimentScore: true,
    themes: { select: { theme: { select: { name: true } } } },
  } as const;
  const where = (sentiment: "NEGATIVE" | "POSITIVE") => ({
    workspaceId: ctx.workspaceId,
    sentiment,
    submittedAt: { gte: p.start, lt: p.end },
  });
  const [neg, pos] = await Promise.all([
    prisma.feedback.findMany({
      where: where("NEGATIVE"),
      orderBy: [{ sentimentScore: "asc" }, { submittedAt: "desc" }, { id: "asc" }],
      take: 60,
      select,
    }),
    prisma.feedback.findMany({
      where: where("POSITIVE"),
      orderBy: [{ sentimentScore: "desc" }, { submittedAt: "desc" }, { id: "asc" }],
      take: 60,
      select,
    }),
  ]);
  return { complaints: diversify(neg, MAX_COMPLAINT_QUOTES), praise: diversify(pos, MAX_PRAISE_QUOTES) };
}

async function writeNarrative(
  stats: ReportStats,
  period: { start: string; end: string; days: number },
  previousPeriod: { start: string; end: string },
  quotes: { complaints: Quote[]; praise: Quote[] },
) {
  const computed = () => buildComputedNarrative(stats, period);
  // Unlike classification or Ask LOOP, a report is still valuable without AI: its figures and quotations come from the
  // database. So a missing provider degrades to the computed narrative, with a note, instead of failing.
  let runtime: AIRuntime;
  try {
    runtime = getAIRuntime();
  } catch (err) {
    if (!(err instanceof AIConfigError)) throw err;
    return {
      narrative: computed(),
      source: "computed" as const,
      note: "AI is not configured, so this summary was generated from the calculated statistics. An admin can connect a provider in Settings.",
      runtime: null,
    };
  }
  const facts = buildFacts(period, previousPeriod, stats);
  const exampleComments = [...quotes.complaints, ...quotes.praise].map((q, i) => ({
    n: i + 1,
    sentiment: q.sentimentScore === null ? null : q.sentimentScore < 0 ? "negative" : "positive",
    text: q.content.slice(0, 240),
  }));

  let narrative: Narrative = computed();
  let note: string | null = null;
  try {
    const raw = await withRetry(() => runtime.llm.completeJson(reportRequest({ facts, quotes: exampleComments, stats, period })));
    const parsed = narrativeSchema.parse(raw);
    const verdict = verifyNarrative(parsed, {
      factsJson: JSON.stringify(facts),
      themeNames: stats.topThemes.map((t) => t.name),
      featureAreas: stats.featureAreas.map((a) => a.area),
      quoteTexts: [...quotes.complaints, ...quotes.praise].map((q) => q.content),
    });
    if (verdict.ok) narrative = parsed;
    else
      note = `The AI narrative was rejected because ${verdict.reason}. This summary was generated from the calculated statistics instead.`;
    if (verdict.ok && !runtime.isLive)
      note = "Demo AI: this narrative was generated by rules from the calculated statistics, not by an AI model.";
    return { narrative, source: (verdict.ok && runtime.isLive ? "ai" : "computed") as "ai" | "computed", note, runtime };
  } catch (err) {
    if (err instanceof ZodError || err instanceof AIOutputError)
      note = "The AI response was not in the required format, so this summary was generated from the calculated statistics instead.";
    else if (err instanceof AIProviderError)
      note = `The AI provider was unavailable (${err.message}) so this summary was generated from the calculated statistics instead.`;
    else {
      console.error("[reports] unexpected narrative error", err);
      note = "The AI narrative could not be produced, so this summary was generated from the calculated statistics instead.";
    }
    return { narrative, source: "computed" as const, note, runtime };
  }
}

export async function generateReport(ctx: AuthContext, input: ReportInput, now = new Date()) {
  const q: AnalyticsQuery = { range: input.range, from: input.from, to: input.to };
  const p = resolvePeriod(q, now);
  const stats = await computeReportStats(ctx, q, now);
  if (stats.total === 0) throw badRequest("There is no feedback in this period. Choose a wider period or add feedback first.");
  const quotes = await selectQuotes(ctx, q, now);
  const period = { start: p.start.toISOString(), end: p.end.toISOString(), days: p.days };
  const previousPeriod = { start: p.prevStart.toISOString(), end: p.prevEnd.toISOString() };
  const { narrative, source, note, runtime } = await writeNarrative(stats, period, previousPeriod, quotes);

  const content: ReportContent = {
    version: 1,
    generatedAt: now.toISOString(),
    period,
    previousPeriod,
    provider: runtime
      ? { name: runtime.provider, live: runtime.isLive, model: runtime.llmModel }
      : { name: "none", live: false, model: "none" },
    stats,
    quotes,
    narrative,
    narrativeSource: source,
    narrativeNote: note,
  };
  const title = input.title ?? `Voice of Customer: ${fmtDay(period.start)} to ${fmtDay(new Date(p.end.getTime() - 1).toISOString())}`;
  const row = await prisma.report.create({
    data: { workspaceId: ctx.workspaceId, createdById: ctx.userId, title, periodStart: p.start, periodEnd: p.end, content },
    select: { id: true },
  });
  return getReport(ctx, row.id);
}

const summarySchema = z.object({
  stats: z.object({ total: z.number(), negativePct: z.number().nullable() }),
  narrativeSource: z.string().optional(),
});

export async function listReports(ctx: AuthContext, page = 1, pageSize = 20) {
  const where = { workspaceId: ctx.workspaceId };
  const [rows, total] = await Promise.all([
    prisma.report.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        title: true,
        periodStart: true,
        periodEnd: true,
        createdAt: true,
        content: true,
        createdBy: { select: { name: true } },
      },
    }),
    prisma.report.count({ where }),
  ]);
  const items = rows.map(({ content, createdBy, ...r }) => {
    const s = summarySchema.safeParse(content);
    return {
      ...r,
      createdBy: createdBy?.name ?? null,
      total: s.success ? s.data.stats.total : null,
      negativePct: s.success ? s.data.stats.negativePct : null,
    };
  });
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getReport(ctx: AuthContext, id: string) {
  const row = await prisma.report.findFirst({
=======
import { prisma } from "@/lib/prisma";
import { notFound } from "@/lib/errors";
import type { AuthContext } from "@/lib/session";
import type { ReportInput } from "@/lib/validations/reports";
import { analyticsQuerySchema, explorerQuerySchema } from "@/lib/validations/analytics";
import { CHANNEL_LABEL } from "@/lib/labels";
import { getOverview } from "@/services/analytics.service";
import { getExplorer, type Quote } from "@/services/explorer.service";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface ReportContent {
  /** Everything below is computed from real rows. `narrative` says plainly that no AI wrote it. */
  narrative: "rule-based";
  period: { from: string; to: string; days: number };
  executiveSummary: string;
  overview: { total: number; previousTotal: number; changePct: number | null; channels: { channel: string; count: number }[] };
  sentiment: {
    positive: number;
    neutral: number;
    negative: number;
    unclassified: number;
    positivePct: number | null;
    negativePct: number | null;
  };
  themes: { id: string; name: string; count: number; negative: number; change: number; spike: boolean }[];
  complaints: Quote[];
  positives: Quote[];
  trends: { id: string; name: string; change: number; direction: string; spike: boolean }[];
  quotes: Quote[];
  actions: string[];
}

/** Builds the report from the workspace's real data. Nothing is invented and no AI model is involved. */
export async function buildReport(ctx: AuthContext, input: ReportInput): Promise<{ title: string; content: ReportContent }> {
  const range = { from: iso(input.from), to: iso(input.to) };
  const aq = analyticsQuerySchema.parse(range);
  const [overview, ex] = await Promise.all([getOverview(ctx, aq), getExplorer(ctx, explorerQuerySchema.parse(range))]);

  const cur = ex.current;
  const topNeg = [...ex.themes]
    .sort((a, b) => b.negative - a.negative || b.count - a.count)
    .filter((t) => t.negative > 0)
    .slice(0, 3);

  const summary: string[] = [];
  if (cur.total === 0) summary.push(`No feedback was received between ${range.from} and ${range.to}.`);
  else {
    summary.push(
      `Between ${range.from} and ${range.to}, ${cur.total.toLocaleString()} feedback ${cur.total === 1 ? "item was" : "items were"} received${
        ex.totalChangePct === null
          ? ""
          : `, ${ex.totalChangePct >= 0 ? "up" : "down"} ${Math.abs(ex.totalChangePct)}% on the previous period`
      }.`,
    );
    if (cur.classified > 0) summary.push(`${cur.negativePct}% of classified feedback was negative and ${cur.positivePct}% was positive.`);
    else summary.push("Sentiment is not available because none of this feedback has been classified yet.");
    if (ex.themes[0]) summary.push(`The most discussed theme was ${ex.themes[0].name} (${ex.themes[0].count} mentions).`);
    if (ex.emerging[0]) summary.push(`${ex.emerging[0].name} grew the most against the previous period.`);
  }

  const actions: string[] = [];
  for (const t of topNeg)
    actions.push(`Review the ${t.negative} negative ${t.negative === 1 ? "mention" : "mentions"} under “${t.name}” and agree an owner.`);
  for (const t of ex.emerging.filter((e) => e.spike).slice(0, 2))
    actions.push(`Investigate the spike in “${t.name}” (${t.count} mentions, ${t.previousCount} previously).`);
  if (cur.unclassified > 0) actions.push(`Classify the ${cur.unclassified} unclassified items so sentiment figures cover all feedback.`);
  if (!actions.length) actions.push("No urgent actions were identified from this period’s data.");

  // Quotes are real feedback rows: a few complaints and a few positives, newest first.
  const quotes = [...ex.complaints.slice(0, 3), ...ex.positives.slice(0, 2)];
  const content: ReportContent = {
    narrative: "rule-based",
    period: { from: range.from, to: range.to, days: ex.period.days },
    executiveSummary: summary.join(" "),
    overview: {
      total: overview.total,
      previousTotal: overview.previousTotal,
      changePct: overview.totalChangePct,
      channels: overview.channels.map((c) => ({ channel: CHANNEL_LABEL[c.channel], count: c.count })),
    },
    sentiment: {
      positive: cur.positive,
      neutral: cur.neutral,
      negative: cur.negative,
      unclassified: cur.unclassified,
      positivePct: cur.positivePct,
      negativePct: cur.negativePct,
    },
    themes: ex.themes
      .slice(0, 8)
      .map((t) => ({ id: t.id, name: t.name, count: t.count, negative: t.negative, change: t.change, spike: t.spike })),
    complaints: ex.complaints,
    positives: ex.positives,
    trends: ex.emerging.map((t) => ({ id: t.id, name: t.name, change: t.change, direction: t.direction, spike: t.spike })),
    quotes,
    actions,
  };
  return { title: input.title ?? `Voice of Customer, ${range.from} to ${range.to}`, content };
}

export async function createReport(ctx: AuthContext, input: ReportInput) {
  const { title, content } = await buildReport(ctx, input);
  const r = await prisma.report.create({
    data: {
      workspaceId: ctx.workspaceId,
      createdById: ctx.userId,
      title,
      periodStart: input.from,
      periodEnd: input.to,
      content: content as object,
    },
    select: { id: true },
  });
  return { id: r.id };
}

export async function listReports(ctx: AuthContext) {
  const rows = await prisma.report.findMany({
    where: { workspaceId: ctx.workspaceId },
    select: { id: true, title: true, periodStart: true, periodEnd: true, createdAt: true, createdBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    periodStart: r.periodStart.toISOString(),
    periodEnd: r.periodEnd.toISOString(),
    createdAt: r.createdAt.toISOString(),
    createdBy: r.createdBy?.name ?? null,
  }));
}

export async function getReport(ctx: AuthContext, id: string) {
  const r = await prisma.report.findFirst({
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
    where: { id, workspaceId: ctx.workspaceId },
    select: {
      id: true,
      title: true,
      periodStart: true,
      periodEnd: true,
      createdAt: true,
      content: true,
      createdBy: { select: { name: true } },
    },
  });
<<<<<<< HEAD
  if (!row) throw notFound("Report");
  const parsed = reportContentSchema.safeParse(row.content);
  if (!parsed.success) throw new ApiError(500, "REPORT_CORRUPT", "This report's data could not be read.");
  return {
    id: row.id,
    title: row.title,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    createdAt: row.createdAt,
    createdBy: row.createdBy?.name ?? null,
    content: parsed.data,
  };
}
=======
  if (!r) throw notFound("Report");
  return {
    id: r.id,
    title: r.title,
    periodStart: r.periodStart.toISOString(),
    periodEnd: r.periodEnd.toISOString(),
    createdAt: r.createdAt.toISOString(),
    createdBy: r.createdBy?.name ?? null,
    content: r.content as unknown as ReportContent,
  };
}

export async function deleteReport(ctx: AuthContext, id: string) {
  const { count } = await prisma.report.deleteMany({ where: { id, workspaceId: ctx.workspaceId } });
  if (!count) throw notFound("Report");
}
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
