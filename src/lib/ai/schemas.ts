import { z } from "zod";

/** Every model response is parsed with these before anything is stored or shown. */
export const classificationSchema = z.object({
  sentiment: z.enum(["POSITIVE", "NEUTRAL", "NEGATIVE"]),
  sentimentScore: z.number().min(-1).max(1),
  themes: z.array(z.string().trim().min(2).max(60)).max(5),
  featureArea: z.string().trim().min(1).max(60),
  explanation: z.string().trim().min(1).max(300),
});
export type Classification = z.infer<typeof classificationSchema>;

export const answerSchema = z.object({
  answer: z.string().trim().min(1).max(4000),
  citations: z.array(z.number().int().min(1)).max(30),
  insufficientEvidence: z.boolean(),
});
export type AnswerOutput = z.infer<typeof answerSchema>;

export const themeDescriptionSchema = z.object({ description: z.string().trim().min(5).max(240) });

// The report narrative schema lives with the report code; re-exported here for the live AI check.
export { narrativeSchema as narrativeSchemaForCheck } from "@/lib/reports/schema";
