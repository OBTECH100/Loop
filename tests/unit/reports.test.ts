import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { buildComputedNarrative, buildFacts } from "@/lib/reports/narrative";
import { reportContentSchema, narrativeSchema } from "@/lib/reports/schema";
import { numbersIn, verifyNarrative, type VerifyContext } from "@/lib/reports/validate";
import { renderReportPdf, sanitizeForPdf } from "@/lib/reports/pdf";
import { reportInputSchema } from "@/lib/validations/analytics";
import { extractPdfText } from "../helpers/pdf";
import { sampleContent, samplePeriod, sampleStats } from "../helpers/reports";

const stats = sampleStats();
const ctx = (over: Partial<VerifyContext> = {}): VerifyContext => ({
  factsJson: JSON.stringify(buildFacts(samplePeriod, { start: "2026-01-15T00:00:00.000Z", end: "2026-02-14T00:00:00.000Z" }, stats)),
  themeNames: stats.topThemes.map((t) => t.name),
  featureAreas: ["Billing"],
  quoteTexts: ["We were charged twice and support never replied."],
  ...over,
});
const good = () => ({
  executiveSummary: "LOOP recorded 6 pieces of feedback, up from 3 in the previous period, and 60% of classified feedback was negative.",
  sentimentChanges: "The negative share rose by 26.7 percentage points compared with the previous period.",
  complaints: "Billing issues dominated the complaints, with 4 negative mentions.",
  positives: "Onboarding experience drew the only clearly positive feedback.",
  emergingTrends: "Billing issues grew from 1 to 4 mentions.",
  recommendedActions: [{ title: "Investigate Billing issues", rationale: "All 4 mentions were negative.", theme: "Billing issues" }],
});

describe("numbersIn", () => {
  it("finds integers, decimals and thousands separators", () => expect(numbersIn("1,200 items, 16.7% up from 3")).toEqual([1200, 16.7, 3]));
});

describe("verifyNarrative: a model cannot slip in anything that is not in the data", () => {
  it("accepts a narrative whose numbers all come from the facts", () =>
    expect(verifyNarrative(narrativeSchema.parse(good()), ctx())).toEqual({ ok: true }));
  it("accepts a rounded figure (26.7 written as 27) but not an invented one", () => {
    expect(
      verifyNarrative(narrativeSchema.parse({ ...good(), sentimentChanges: "The negative share rose by 27 percentage points." }), ctx()).ok,
    ).toBe(true);
    const v = verifyNarrative(
      narrativeSchema.parse({ ...good(), executiveSummary: "Feedback grew by 83% and 60% was negative overall." }),
      ctx(),
    );
    expect(v).toMatchObject({ ok: false, reason: expect.stringContaining("83") });
  });
  it("rejects a quotation that is not real, but allows a real one and theme names", () => {
    const fake = verifyNarrative(
      narrativeSchema.parse({ ...good(), complaints: 'One customer said "the checkout destroyed our entire quarterly plan" which hurt.' }),
      ctx(),
    );
    expect(fake).toMatchObject({ ok: false, reason: expect.stringContaining("quotation") });
    expect(
      verifyNarrative(
        narrativeSchema.parse({ ...good(), complaints: 'One customer said "We were charged twice and support never replied" which hurt.' }),
        ctx(),
      ).ok,
    ).toBe(true);
    expect(
      verifyNarrative(narrativeSchema.parse({ ...good(), complaints: 'The theme "Onboarding experience" was positive.' }), ctx()).ok,
    ).toBe(true);
  });
  it("rejects a quotation that is a partial, altered copy of a real one", () => {
    const altered = verifyNarrative(
      narrativeSchema.parse({
        ...good(),
        complaints: 'A customer wrote "We were charged three times and support never replied" which is bad.',
      }),
      ctx(),
    );
    expect(altered.ok).toBe(false);
  });
  it("rejects actions for themes that do not exist", () => {
    const v = verifyNarrative(
      narrativeSchema.parse({
        ...good(),
        recommendedActions: [{ title: "Fix the thing now", rationale: "Customers are unhappy about it.", theme: "Shipping delays" }],
      }),
      ctx(),
    );
    expect(v).toMatchObject({ ok: false, reason: expect.stringContaining("Shipping delays") });
  });
});

describe("facts given to the model and the verifier", () => {
  it("never contain database ids, so digits inside an id cannot make an invented number look legitimate", () => {
    const withIds = sampleStats({
      topThemes: [
        { ...stats.topThemes[0], id: "cm83x83y83z0083" },
        { ...stats.topThemes[1], id: "cmq83a" },
      ],
    });
    const facts = buildFacts(samplePeriod, { start: "2026-01-15T00:00:00.000Z", end: "2026-02-14T00:00:00.000Z" }, withIds);
    const json = JSON.stringify(facts);
    expect(json).not.toContain("cm83x83y83z0083");
    expect(json).not.toMatch(/"id"/);
    const invented = narrativeSchema.parse({ ...good(), executiveSummary: "Feedback grew by 83% this period, with 60% of it negative." });
    const verdict = verifyNarrative(invented, {
      factsJson: json,
      themeNames: withIds.topThemes.map((t) => t.name),
      featureAreas: ["Billing"],
      quoteTexts: [],
    });
    expect(verdict).toMatchObject({ ok: false, reason: expect.stringContaining("83") });
  });
});

describe("computed narrative (no AI)", () => {
  it("is complete, passes the same verification, and contains no quotation marks", () => {
    const n = buildComputedNarrative(stats, samplePeriod);
    expect(narrativeSchema.safeParse(n).success).toBe(true);
    expect(verifyNarrative(n, ctx())).toEqual({ ok: true });
    const allText = [
      n.executiveSummary,
      n.sentimentChanges,
      n.complaints,
      n.positives,
      n.emergingTrends,
      ...n.recommendedActions.flatMap((a) => [a.title, a.rationale]),
    ].join(" ");
    expect(allText).not.toMatch(/["“”]/);
    expect(n.executiveSummary).toContain("6 pieces of feedback");
    expect(n.executiveSummary).toContain("up 100%");
    expect(n.sentimentChanges).toContain("rose by 26.7 percentage points to 60%");
    expect(n.recommendedActions[0]).toMatchObject({ title: "Investigate Billing issues", theme: "Billing issues" });
  });
  it("reads naturally: spike flags sit inside the parentheses and counts are pluralised correctly", () => {
    const n = buildComputedNarrative(stats, samplePeriod);
    expect(n.emergingTrends).toBe(
      "Themes that grew against the previous period: Billing issues (1 to 4 mentions, spike) and Onboarding experience (new, 1 mention).",
    );
    expect(n.emergingTrends).not.toMatch(/, a spike/);
    const single = buildComputedNarrative(sampleStats({ topThemes: [{ ...stats.topThemes[1], count: 1 }] }), samplePeriod);
    expect(single.executiveSummary).toContain("The most discussed theme was Onboarding experience with 1 mention.");
  });

  it("handles empty or partial data honestly instead of inventing", () => {
    const empty = sampleStats({
      total: 4,
      previousTotal: 0,
      totalChangePct: null,
      sentiment: { positive: 0, neutral: 0, negative: 0, unclassified: 4, classified: 0 },
      positivePct: null,
      negativePct: null,
      negativeChangePoints: null,
      topThemes: [],
      emergingThemes: [],
      channels: [],
      featureAreas: [],
    });
    const n = buildComputedNarrative(empty, samplePeriod);
    expect(n.executiveSummary).toContain("None of it has been classified");
    expect(n.sentimentChanges).toContain("no earlier period");
    expect(n.complaints).toContain("No themes");
    expect(n.recommendedActions.map((a) => a.title)).toContain("Classify the remaining feedback");
  });
});

describe("report input and stored-content schemas", () => {
  it("validates period input", () => {
    expect(reportInputSchema.parse({}).range).toBe("30d");
    expect(reportInputSchema.safeParse({ from: "2026-03-01" }).success).toBe(false);
    expect(reportInputSchema.safeParse({ range: "1y" }).success).toBe(false);
    expect(reportInputSchema.safeParse({ title: "x" }).success).toBe(false);
    expect(reportInputSchema.safeParse({ from: "2026-03-01", to: "2026-03-31", title: "March review" }).success).toBe(true);
  });
  it("round-trips stored content and rejects damaged content", () => {
    const c = sampleContent();
    expect(reportContentSchema.parse(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(reportContentSchema.safeParse({ ...c, version: 2 }).success).toBe(false);
    expect(reportContentSchema.safeParse({ ...c, stats: { total: "six" } }).success).toBe(false);
  });
});

describe("PDF export", () => {
  it("sanitizes characters the built-in fonts cannot draw instead of crashing", async () => {
    const doc = await PDFDocument.create();
    const set = new Set((await doc.embedFont(StandardFonts.Helvetica)).getCharacterSet());
    expect(sanitizeForPdf("Café “quoted” – ok", set)).toBe("Café “quoted” – ok");
    expect(sanitizeForPdf("Great 😀 app 日本語", set)).toBe("Great ? app ???");
  });

  it("renders a valid, complete PDF whose text matches the stored report", async () => {
    const bytes = await renderReportPdf({ title: "Voice of Customer: March", createdBy: "Alex Analyst", content: sampleContent() });
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(parsed.getTitle()).toBe("Voice of Customer: March");
    const text = extractPdfText(bytes);
    for (const needle of [
      "Voice of Customer: March",
      "1. Executive summary",
      "2. Feedback volume",
      "3. Major themes",
      "4. Sentiment distribution",
      "5. Sentiment changes",
      "6. Important complaints",
      "7. Positive feedback",
      "8. Representative customer quotations",
      "9. Emerging trends",
      "10. Recommended actions",
      "We were charged twice and support never replied.",
      "Love the onboarding flow",
      "Billing issues",
      "Investigate Billing issues",
      "Demo AI",
      "Page 1 of",
    ]) {
      expect(text, needle).toContain(needle);
    }
    expect(text).toMatch(/6\s+feedback items/);
  });

  it("never throws on hostile or unusual content: emoji, CJK, giant words, huge quotes, many pages", async () => {
    const long = "word ".repeat(300);
    const content = sampleContent({
      quotes: {
        complaints: Array.from({ length: 5 }, (_, i) => ({
          feedbackId: `c${i}`,
          content: `😀 日本語 ${"x".repeat(150)} ${long}`.slice(0, 400),
          truncated: true,
          channel: "NPS_SURVEY",
          customerLabel: "Zoë 王",
          submittedAt: "2026-03-01T00:00:00.000Z",
          sentimentScore: -0.5,
          themes: [],
        })),
        praise: [],
      },
      narrative: {
        ...sampleContent().narrative,
        executiveSummary: long,
        complaints: `https://example.com/${"a".repeat(400)}`,
        positives: long,
        emergingTrends: long,
        sentimentChanges: long,
      },
    });
    const bytes = await renderReportPdf({ title: "Rapport 😀 日本語 " + "T".repeat(150), createdBy: null, content });
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(extractPdfText(bytes)).toContain("Page 2 of");
  });
});
