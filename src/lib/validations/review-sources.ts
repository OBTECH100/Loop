import { z } from "zod";

/** Storefront country, two letters (us, gb, ng ...). Each country has its own reviews. */
export const countrySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2}$/, "Choose a country.")
  .default("us");

export const searchAppsQuerySchema = z.object({
  term: z.string().trim().min(2, "Type at least 2 characters.").max(80),
  country: countrySchema,
});

export const addReviewSourceSchema = z.object({
  externalId: z.string().regex(/^\d{3,15}$/, "Invalid app id."),
  name: z.string().trim().min(1).max(120),
  developer: z.string().trim().max(120).optional(),
  iconUrl: z.string().url().max(500).optional(),
  country: countrySchema,
});
export type AddReviewSourceInput = z.infer<typeof addReviewSourceSchema>;
