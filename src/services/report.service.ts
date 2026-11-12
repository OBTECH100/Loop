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
