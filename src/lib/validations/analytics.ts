import { Channel, Sentiment } from "@prisma/client";
import { z } from "zod";
import { dateOnly } from "@/lib/validations/feedback";

const MAX_SPAN_DAYS = 366;

<<<<<<< HEAD
const base = z.object({
=======
const baseShape = {
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  range: z.enum(["7d", "30d", "90d"]).default("30d"),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  channel: z.nativeEnum(Channel).optional(),
<<<<<<< HEAD
});

const refineRange = (q: { from?: Date; to?: Date }, ctx: z.RefinementCtx) => {
=======
};

function checkRange(q: { from?: Date; to?: Date }, ctx: z.RefinementCtx) {
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  if (!!q.from !== !!q.to) ctx.addIssue({ code: "custom", message: "Provide both from and to, or neither.", path: ["from"] });
  if (q.from && q.to) {
    if (q.from > q.to) ctx.addIssue({ code: "custom", message: "from must be on or before to.", path: ["from"] });
    else if ((q.to.getTime() - q.from.getTime()) / 86_400_000 > MAX_SPAN_DAYS)
      ctx.addIssue({ code: "custom", message: `Range cannot exceed ${MAX_SPAN_DAYS} days.`, path: ["to"] });
  }
<<<<<<< HEAD
};

export const analyticsQuerySchema = base.superRefine(refineRange);

/** Reports cover a whole period (no channel filter) and can be titled. */
export const reportInputSchema = base
  .omit({ channel: true })
  .extend({ title: z.string().trim().min(3, "Use at least 3 characters.").max(120).optional() })
  .superRefine(refineRange);

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type ReportInput = z.infer<typeof reportInputSchema>;
=======
}

export const analyticsQuerySchema = z.object(baseShape).superRefine(checkRange);

/** The Analytics page can also filter by sentiment and theme. */
export const explorerQuerySchema = z
  .object({ ...baseShape, sentiment: z.nativeEnum(Sentiment).optional(), theme: z.string().min(1).max(64).optional() })
  .superRefine(checkRange);

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type ExplorerQuery = z.infer<typeof explorerQuerySchema>;
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
