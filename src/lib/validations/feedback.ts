import { Channel, FeedbackStatus, Sentiment } from "@prisma/client";
import { z } from "zod";

const oneDayAhead = () => Date.now() + 24 * 60 * 60 * 1000;
/** Calendar date, YYYY-MM-DD, interpreted as UTC. */
export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
  .transform((s) => new Date(`${s}T00:00:00.000Z`))
  .refine((d) => !Number.isNaN(d.getTime()), "Invalid date.");

export const createFeedbackSchema = z.object({
  content: z.string().trim().min(5, "Feedback must be at least 5 characters.").max(5000),
  channel: z.nativeEnum(Channel),
  customerLabel: z
    .string()
    .trim()
    .max(120)
    .transform((v) => v || undefined)
    .optional(),
  submittedAt: z.coerce
    .date()
    .refine((d) => d.getTime() <= oneDayAhead(), "Date cannot be in the future.")
    .optional(),
});

// Only status is editable. Re-classification is its own endpoint (Phase 3).
export const updateFeedbackSchema = z.object({ status: z.nativeEnum(FeedbackStatus) });

export const replyBodySchema = z.object({ tone: z.enum(["friendly", "formal"]).default("friendly") });

export const listFeedbackQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(200).optional(),
  channel: z.nativeEnum(Channel).optional(),
  status: z.nativeEnum(FeedbackStatus).optional(),
  sentiment: z.nativeEnum(Sentiment).optional(),
  theme: z.string().min(1).max(64).optional(),
  /** Exact customer label (case-insensitive). The Customers page links here. */
  customer: z.string().trim().min(1).max(120).optional(),
  from: dateOnly.optional(), // inclusive
  to: dateOnly.optional(), // inclusive (whole day)
});

export const bulkFeedbackSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), ids: z.array(z.string().min(1).max(64)).min(1).max(100), status: z.nativeEnum(FeedbackStatus) }),
  z.object({ action: z.literal("delete"), ids: z.array(z.string().min(1).max(64)).min(1).max(100) }),
]);

export const simulateSchema = z.object({
  count: z.coerce.number().int().min(1).max(50).default(10),
  channel: z.nativeEnum(Channel).optional(),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
export type ListFeedbackQuery = z.infer<typeof listFeedbackQuerySchema>;
export type BulkFeedbackInput = z.infer<typeof bulkFeedbackSchema>;
