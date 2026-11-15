import { z } from "zod";

const isoDate = z.string().min(10).max(40);

export const quoteSchema = z.object({
  feedbackId: z.string(),
  /** Verbatim from the database (cut at 400 characters; `truncated` says so). Never written by the model. */
  content: z.string(),
  truncated: z.boolean(),
  channel: z.string(),
  customerLabel: z.string().nullable(),
  submittedAt: isoDate,
  sentimentScore: z.number().nullable(),
  themes: z.array(z.string()),
});
export type Quote = z.infer<typeof quoteSchema>;

const themeStat = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number().int(),
  previousCount: z.number().int(),
  change: z.number().int(),
  direction: z.enum(["up", "down", "flat", "new"]),
  spike: z.boolean(),
  positive: z.number().int(),
  neutral: z.number().int(),
  negative: z.number().int(),
});

/** Everything numeric in a report. Calculated in code from PostgreSQL; the model never produces these. */
export const statsSchema = z.object({
  total: z.number().int(),
  previousTotal: z.number().int(),
  totalChangePct: z.number().nullable(),
  sentiment: z.object({
    positive: z.number().int(),
    neutral: z.number().int(),
    negative: z.number().int(),
    unclassified: z.number().int(),
    classified: z.number().int(),
  }),
  positivePct: z.number().nullable(),
  negativePct: z.number().nullable(),
  negativeChangePoints: z.number().nullable(),
  channels: z.array(z.object({ channel: z.string(), count: z.number().int() })),
  topThemes: z.array(themeStat),
  emergingThemes: z.array(z.string()),
  featureAreas: z.array(z.object({ area: z.string(), count: z.number().int(), negative: z.number().int() })),
});
export type ReportStats = z.infer<typeof statsSchema>;

/** The only part the model writes. Validated here, then checked against the facts in validate.ts. */
export const narrativeSchema = z.object({
  executiveSummary: z.string().trim().min(20).max(1500),
  sentimentChanges: z.string().trim().min(10).max(1000),
  complaints: z.string().trim().min(10).max(1200),
  positives: z.string().trim().min(10).max(1000),
  emergingTrends: z.string().trim().min(10).max(1000),
  recommendedActions: z
    .array(
      z.object({
        title: z.string().trim().min(5).max(140),
        rationale: z.string().trim().min(10).max(500),
        theme: z.string().trim().max(60).optional(),
      }),
    )
    .min(1)
    .max(6),
});
export type Narrative = z.infer<typeof narrativeSchema>;

export const reportContentSchema = z.object({
  version: z.literal(1),
  generatedAt: isoDate,
  period: z.object({ start: isoDate, end: isoDate, days: z.number().int() }),
  previousPeriod: z.object({ start: isoDate, end: isoDate }),
  provider: z.object({ name: z.string(), live: z.boolean(), model: z.string() }),
  stats: statsSchema,
  quotes: z.object({ complaints: z.array(quoteSchema), praise: z.array(quoteSchema) }),
  narrative: narrativeSchema,
  /** "ai": written by the model and passed every check. "computed": built by code from the statistics. */
  narrativeSource: z.enum(["ai", "computed"]),
  narrativeNote: z.string().nullable(),
});
export type ReportContent = z.infer<typeof reportContentSchema>;
