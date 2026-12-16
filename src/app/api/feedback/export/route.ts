import { NextResponse } from "next/server";
import { parseQuery, withAuth } from "@/lib/api";
import { toCsv } from "@/lib/csv-export";
import { enforce } from "@/lib/rate-limit";
import { EXPORT } from "@/lib/rate-limit-rules";
import { listFeedbackQuerySchema } from "@/lib/validations/feedback";
import { exportFeedback, MAX_EXPORT_ROWS } from "@/services/feedback.service";

export const dynamic = "force-dynamic";

const HEADER = [
  "id",
  "received",
  "channel",
  "customer",
  "sentiment",
  "sentiment_score",
  "feature_area",
  "themes",
  "status",
  "classification",
  "content",
];

/** Downloads the inbox view described by the same filters as GET /api/feedback (paging is ignored, capped at 5,000 rows). */
export const GET = withAuth("feedback:read", async (ctx, req) => {
  await enforce(EXPORT, ctx.userId);
  const { items, truncated } = await exportFeedback(ctx, parseQuery(req, listFeedbackQuerySchema));
  const csv = toCsv(
    HEADER,
    items.map((f) => [
      f.id,
      f.submittedAt.toISOString(),
      f.channel,
      f.customerLabel,
      f.sentiment,
      f.sentimentScore,
      f.featureArea,
      f.themes.map((t) => t.theme.name).join("; "),
      f.status,
      f.classificationStatus,
      f.content,
    ]),
  );
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="loop-feedback-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "x-loop-rows": String(items.length),
      "x-loop-truncated": truncated ? `true (first ${MAX_EXPORT_ROWS} rows)` : "false",
    },
  });
});
