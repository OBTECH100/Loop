import { z } from "zod";

export const classifyRequestSchema = z.object({
  /** Re-label these specific items (the "Reclassify" button). Leave out to label the next unclassified items. */
  ids: z.array(z.string().min(1).max(64)).min(1).max(15).optional(),
  limit: z.number().int().min(1).max(15).optional(),
});
export type ClassifyRequest = z.infer<typeof classifyRequestSchema>;
