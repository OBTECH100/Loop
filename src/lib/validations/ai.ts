import { z } from "zod";

export const askSchema = z.object({
  question: z.string().trim().min(3, "Ask a full question.").max(500, "Keep the question under 500 characters."),
});
export const classifyBatchSchema = z.object({ limit: z.coerce.number().int().min(1).max(25).default(10) });
export const embeddingsSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) });
