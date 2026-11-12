import { EMBEDDING_DIMS, type Embedder, type JsonLlm, type JsonLlmRequest } from "@/lib/ai/types";
import { buildComputedNarrative } from "@/lib/reports/narrative";
import type { ReportStats } from "@/lib/reports/schema";

/**
 * OFFLINE DEVELOPMENT PROVIDER. Not an AI model: keyword rules and a hashed bag-of-words embedding.
 * It exists so the whole pipeline (classification, themes, Ask LOOP) runs and is testable without
 * API keys. Its outputs say so, and the UI shows a "demo AI" notice whenever it is active.
 */

const STOP = new Set(
  "the and for with that this was are but not you your our from have has had its they them then than into out all any can its were been being would could should about over just also very more most some such only when what which while who how why where there their here".split(
    " ",
  ),
);

export function stem(w: string): string {
  for (const suf of ["ing", "ed", "es", "s"]) if (w.length > suf.length + 2 && w.endsWith(suf)) return w.slice(0, -suf.length);
  return w;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP.has(t))
    .map(stem);
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function hashEmbed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMS).fill(0);
  for (const t of tokenize(text)) {
    const h = fnv1a(t);
    v[h % EMBEDDING_DIMS] += (h >>> 16) & 1 ? 1 : -1;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (norm === 0) {
    v[0] = 1;
    return v;
  }
  return v.map((x) => x / norm);
}

export class MockEmbedder implements Embedder {
  readonly model: string = "mock-hash-1536-v1";
  readonly isLive = false;
  readonly minSimilarity = 0.15;
  readonly themeSimilarity: number;
  constructor(themeSimilarity = 0.55) {
    this.themeSimilarity = themeSimilarity;
  }
  async embed(texts: string[]): Promise<number[][]> {
    return texts.map(hashEmbed);
  }
}

const POSITIVE = new Set(
  "love loved great helpful thank thanks outstanding smooth improvement saved quick quickly fast friendly reliable straightforward genuinely recommend excellent perfect easy clean listen finally"
    .split(" ")
    .map(stem),
);
const NEGATIVE = new Set(
  "crash crashes broken slow twice cannot fail fails failed failing confusing expensive painful missing bug timeout silently skipped never worse hate frustrating error lost wrong hard sluggish pain"
    .split(" ")
    .map(stem),
);

const THEME_RULES: [RegExp, string, string][] = [
  [/charg|invoice|billing|refund|payment/i, "Billing issues", "Billing"],
  [/pric|expens|cost|tier|plan\b/i, "Pricing clarity", "Pricing"],
  [/export|pdf/i, "Export problems", "Reports"],
  [/search|slow|latency|sluggish|performance|ten seconds/i, "Performance", "Search"],
  [/notif/i, "Notification overload", "Notifications"],
  [/sso|saml|audit|compliance|permission|security|residency/i, "Enterprise security", "Security"],
  [/onboard|set ?up|getting started|checklist/i, "Onboarding experience", "Onboarding"],
  [/support|ticket|replied|respond|customer success/i, "Support experience", "Support"],
  [/import|csv/i, "Data import issues", "Import"],
  [/crash|\bbug\b|broken|error/i, "Stability issues", "Stability"],
  [/request|wish|would like|is there a way|bulk|feature/i, "Feature requests", "General"],
];

interface ClassifyInput {
  content: string;
  existingThemes: string[];
}
interface AnswerInput {
  question: string;
  evidence: { n: number; content: string }[];
}
interface ThemeInput {
  name: string;
  samples: string[];
}

export class MockJsonLlm implements JsonLlm {
  readonly name = "mock";

  async completeJson(req: JsonLlmRequest): Promise<unknown> {
    switch (req.task) {
      case "classify":
        return this.classify(req.input as ClassifyInput);
      case "answer":
        return this.answer(req.input as AnswerInput);
      case "describe_theme": {
        const i = req.input as ThemeInput;
        return { description: `Feedback grouped as “${i.name}” (offline mock description from ${i.samples.length} examples).` };
      }
      case "report": {
        const i = req.input as { stats: ReportStats; period: { start: string; end: string; days: number } };
        return buildComputedNarrative(i.stats, i.period);
      }
      default:
        throw new Error(`The mock provider does not implement task "${req.task}".`);
    }
  }

  private classify({ content, existingThemes }: ClassifyInput) {
    const tokens = tokenize(content);
    const pos = tokens.filter((t) => POSITIVE.has(t)).length;
    const neg = tokens.filter((t) => NEGATIVE.has(t)).length;
    const score = Math.round(((pos - neg) / (pos + neg + 1)) * 100) / 100;
    const sentiment = score > 0.15 ? "POSITIVE" : score < -0.15 ? "NEGATIVE" : "NEUTRAL";
    const matches = THEME_RULES.filter(([re]) => re.test(content)).slice(0, 3);
    const reuse = (name: string) => existingThemes.find((t) => t.toLowerCase() === name.toLowerCase()) ?? name;
    return {
      sentiment,
      sentimentScore: score,
      themes: matches.map(([, theme]) => reuse(theme)),
      featureArea: matches[0]?.[2] ?? "General",
      explanation: `Offline mock classifier (keyword rules), not an AI model: ${pos} positive and ${neg} negative cues.`,
    };
  }

  private answer({ evidence }: AnswerInput) {
    const top = evidence.slice(0, 3);
    const quotes = top.map((e) => `“${e.content.length > 110 ? `${e.content.slice(0, 107)}…` : e.content}” [${e.n}]`).join(" ");
    return {
      answer: `Offline demo summary: the closest of the ${evidence.length} retrieved feedback items say ${quotes}`,
      citations: top.map((e) => e.n),
      insufficientEvidence: false,
    };
  }
}
