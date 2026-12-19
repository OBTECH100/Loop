import { z } from "zod";
import { dateOnly } from "@/lib/validations/feedback";

export const askSchema = z.object({ question: z.string().trim().min(2, "Ask a question first.").max(500) });

export const reportInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .max(120)
      .transform((v) => v || undefined)
      .optional(),
    from: dateOnly,
    to: dateOnly,
  })
  .superRefine((r, ctx) => {
    if (r.from > r.to) ctx.addIssue({ code: "custom", message: "Start date must be on or before the end date.", path: ["from"] });
    else if ((r.to.getTime() - r.from.getTime()) / 86_400_000 > 366)
      ctx.addIssue({ code: "custom", message: "A report can cover at most 366 days.", path: ["to"] });
  });
export type ReportInput = z.infer<typeof reportInputSchema>;
