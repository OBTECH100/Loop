import type { Narrative } from "@/lib/reports/schema";

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

export function numbersIn(text: string): number[] {
  return (text.match(NUMBER) ?? []).map((s) => Number(s.replace(/,/g, ""))).filter((n) => Number.isFinite(n));
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export interface VerifyContext {
  /** JSON of every fact the model was shown. Any number it writes must appear here (or be a rounding of one). */
  factsJson: string;
  themeNames: string[];
  featureAreas: string[];
  /** Full text of the quotations the report will print (all come from the database). */
  quoteTexts: string[];
}

export type Verdict = { ok: true } | { ok: false; reason: string };

/**
 * Last line of defence against a model that invents things. The narrative is rejected (and replaced by a
 * computed one) if it contains a number that is not in the facts, a quotation that is not real, or a
 * recommendation about a theme that does not exist.
 */
export function verifyNarrative(n: Narrative, ctx: VerifyContext): Verdict {
  const facts = numbersIn(ctx.factsJson);
  const allowedNumber = (x: number) => facts.some((f) => f === x || (Number.isInteger(x) && Math.round(f) === x));
  const texts = [
    n.executiveSummary,
    n.sentimentChanges,
    n.complaints,
    n.positives,
    n.emergingTrends,
    ...n.recommendedActions.flatMap((a) => [a.title, a.rationale]),
  ];

  for (const t of texts) {
    for (const x of numbersIn(t))
      if (!allowedNumber(x)) return { ok: false, reason: `it contained the figure ${x}, which is not in the calculated statistics` };
  }

  const allowedSpans = [...ctx.quoteTexts, ...ctx.themeNames, ...ctx.featureAreas].map(norm);
  for (const t of texts) {
    for (const m of t.matchAll(/["“]([^"“”]{20,})["”]/g)) {
      const span = norm(m[1]);
      if (!allowedSpans.some((a) => a.includes(span)))
        return { ok: false, reason: "it contained a quotation that is not in your feedback" };
    }
  }

  const themeKeys = new Set(ctx.themeNames.map(norm));
  for (const a of n.recommendedActions) {
    if (a.theme && !themeKeys.has(norm(a.theme)))
      return { ok: false, reason: `it recommended action on a theme that does not exist (${a.theme})` };
  }
  return { ok: true };
}
