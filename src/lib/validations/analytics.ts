import { Channel } from "@prisma/client";
import { z } from "zod";
import { dateOnly } from "@/lib/validations/feedback";

const MAX_SPAN_DAYS = 366;

export const analyticsQuerySchema = z
  .object({
    range: z.enum(["7d", "30d", "90d"]).default("30d"),
    from: dateOnly.optional(),
    to: dateOnly.optional(),
    channel: z.nativeEnum(Channel).optional(),
  })
  .superRefine((q, ctx) => {
    if (!!q.from !== !!q.to) ctx.addIssue({ code: "custom", message: "Provide both from and to, or neither.", path: ["from"] });
    if (q.from && q.to) {
      if (q.from > q.to) ctx.addIssue({ code: "custom", message: "from must be on or before to.", path: ["from"] });
      else if ((q.to.getTime() - q.from.getTime()) / 86_400_000 > MAX_SPAN_DAYS)
        ctx.addIssue({ code: "custom", message: `Range cannot exceed ${MAX_SPAN_DAYS} days.`, path: ["to"] });
    }
  });

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
