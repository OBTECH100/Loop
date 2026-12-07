import type { Narrative, ReportStats } from "@/lib/reports/schema";

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export { fmtDay };

/**
 * The single definition of "the facts" for a report. The model is shown exactly this, and verification allows only
 * numbers found in it. `firstDay`/`lastDay` are the human-readable inclusive dates (the stored `end` is exclusive).
 */
export function buildFacts(
  period: { start: string; end: string; days: number },
  previousPeriod: { start: string; end: string },
  stats: ReportStats,
) {
  // Database ids are left out on purpose: the model does not need them, and random id strings contain digit runs that
  // would make an invented number look "present in the facts".
  const topThemes = stats.topThemes.map((t) => {
    const { id: _id, ...rest } = t;
    void _id;
    return rest;
  });
  return {
    period,
    previousPeriod,
    firstDay: period.start.slice(0, 10),
    lastDay: new Date(new Date(period.end).getTime() - 1).toISOString().slice(0, 10),
    stats: { ...stats, topThemes },
  };
}

const mentions = (n: number) => `${n} ${n === 1 ? "mention" : "mentions"}`;
const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/**
 * Builds a complete narrative from the statistics with plain code (no AI). It is used when the model is
 * unavailable or its answer fails verification, and by the offline mock provider. Every figure comes from `stats`.
 * Theme names are NOT wrapped in quotation marks, so the text can never be mistaken for a customer quotation.
 */
export function buildComputedNarrative(stats: ReportStats, period: { start: string; end: string; days: number }): Narrative {
  const s = stats.sentiment;
  const top = stats.topThemes[0];
  const change =
    stats.totalChangePct === null
      ? ""
      : `, ${stats.totalChangePct >= 0 ? "up" : "down"} ${Math.abs(stats.totalChangePct)}% on the previous ${period.days} days`;
  const sentimentLine =
    stats.sentiment.classified === 0
      ? "None of it has been classified yet, so there is no sentiment breakdown."
      : `${s.classified} items were classified: ${stats.positivePct}% positive and ${stats.negativePct}% negative.`;
  const executiveSummary = `Between ${fmtDay(period.start)} and ${fmtDay(new Date(new Date(period.end).getTime() - 1).toISOString())}, LOOP recorded ${stats.total} pieces of feedback${change}. ${sentimentLine}${
    top ? ` The most discussed theme was ${top.name} with ${mentions(top.count)}.` : ""
  }`;

  const sentimentChanges =
    stats.negativeChangePoints === null
      ? "There is no earlier period with classified feedback to compare against, so no change in sentiment can be reported."
      : stats.negativeChangePoints === 0
        ? `The negative share was unchanged at ${stats.negativePct}% compared with the previous period.`
        : `The negative share ${stats.negativeChangePoints > 0 ? "rose" : "fell"} by ${Math.abs(stats.negativeChangePoints)} percentage points to ${stats.negativePct}% compared with the previous period.`;

  const byNegative = [...stats.topThemes].filter((t) => t.negative > 0).sort((a, b) => b.negative - a.negative || b.count - a.count);
  const complaints = byNegative.length
    ? `The themes with the most negative mentions were ${list(byNegative.slice(0, 3).map((t) => `${t.name} (${t.negative} of ${t.count})`))}.`
    : "No themes had negative mentions in this period.";

  const byPositive = [...stats.topThemes].filter((t) => t.positive > 0).sort((a, b) => b.positive - a.positive || b.count - a.count);
  const positives = byPositive.length
    ? `The themes with the most positive mentions were ${list(byPositive.slice(0, 3).map((t) => `${t.name} (${t.positive} of ${t.count})`))}.`
    : "No themes had clearly positive mentions in this period.";

  const emerging = stats.topThemes.filter((t) => stats.emergingThemes.includes(t.name));
  const emergingTrends = emerging.length
    ? `Themes that grew against the previous period: ${list(emerging.map((t) => (t.direction === "new" ? `${t.name} (new, ${mentions(t.count)}${t.spike ? ", spike" : ""})` : `${t.name} (${t.previousCount} to ${mentions(t.count)}${t.spike ? ", spike" : ""})`)))}.`
    : "No themes grew notably against the previous period.";

  const actions: Narrative["recommendedActions"] = byNegative.slice(0, 3).map((t) => ({
    title: `Investigate ${t.name}`,
    rationale: `${t.negative} of its ${t.count} mentions were negative${t.spike ? " and it is a spike against the previous period" : ""}.`,
    theme: t.name,
  }));
  if (stats.sentiment.classified < stats.total) {
    actions.push({
      title: "Classify the remaining feedback",
      rationale: `${stats.sentiment.unclassified} of ${stats.total} items are not classified yet, so sentiment figures cover only part of the feedback.`,
    });
  }
  if (actions.length === 0)
    actions.push({ title: "Keep monitoring feedback", rationale: "No theme stood out as a concern in this period." });

  return { executiveSummary, sentimentChanges, complaints, positives, emergingTrends, recommendedActions: actions.slice(0, 6) };
}
