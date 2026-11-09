import { Channel, FeedbackStatus, Sentiment } from "@prisma/client";
import { z } from "zod";

const oneDayAhead = () => Date.now() + 24 * 60 * 60 * 1000;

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

// Only status is editable in Phase 1. Re-classification is its own endpoint (Phase 3).
export const updateFeedbackSchema = z.object({ status: z.nativeEnum(FeedbackStatus) });

export const listFeedbackQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(200).optional(),
  channel: z.nativeEnum(Channel).optional(),
  status: z.nativeEnum(FeedbackStatus).optional(),
  sentiment: z.nativeEnum(Sentiment).optional(),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
export type ListFeedbackQuery = z.infer<typeof listFeedbackQuerySchema>;
