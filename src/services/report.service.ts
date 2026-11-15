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
