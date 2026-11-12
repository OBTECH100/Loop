import { Channel } from "@prisma/client";
import { z } from "zod";
import { dateOnly } from "@/lib/validations/feedback";

const MAX_SPAN_DAYS = 366;

const base = z.object({
  range: z.enum(["7d", "30d", "90d"]).default("30d"),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  channel: z.nativeEnum(Channel).optional(),
});

const refineRange = (q: { from?: Date; to?: Date }, ctx: z.RefinementCtx) => {
    if (!!q.from !== !!q.to) ctx.addIssue({ code: "custom", message: "Provide both from and to, or neither.", path: ["from"] });
    if (q.from && q.to) {
      if (q.from > q.to) ctx.addIssue({ code: "custom", message: "from must be on or before to.", path: ["from"] });
      else if ((q.to.getTime() - q.from.getTime()) / 86_400_000 > MAX_SPAN_DAYS)
        ctx.addIssue({ code: "custom", message: `Range cannot exceed ${MAX_SPAN_DAYS} days.`, path: ["to"] });
    }
};

export const analyticsQuerySchema = base.superRefine(refineRange);

/** Reports cover a whole period (no channel filter) and can be titled. */
export const reportInputSchema = base
  .omit({ channel: true })
  .extend({ title: z.string().trim().min(3, "Use at least 3 characters.").max(120).optional() })
  .superRefine(refineRange);

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type ReportInput = z.infer<typeof reportInputSchema>;
