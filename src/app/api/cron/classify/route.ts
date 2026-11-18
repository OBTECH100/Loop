import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { errorResponse, ok } from "@/lib/api";
import { unauthorized } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { pruneRateLimits } from "@/lib/rate-limit";
import { systemContext } from "@/lib/system-context";
import { classifyPending, MAX_ATTEMPTS } from "@/services/classification.service";
import { backfillEmbeddings } from "@/services/embedding.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_WORKSPACES_PER_RUN = 10;

function secretMatches(header: string | null, secret: string): boolean {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Scheduled worker (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). Drains the classification queue and
 * backfills embeddings for a few workspaces per run. Disabled (503) until CRON_SECRET is set.
 */
export async function GET(req: Request): Promise<NextResponse> {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 16)
      return NextResponse.json(
        { error: { code: "CRON_DISABLED", message: "Set CRON_SECRET (16+ characters) to enable the scheduler." } },
        { status: 503 },
      );
    if (!secretMatches(req.headers.get("authorization"), secret)) throw unauthorized("Invalid scheduler credentials.");

    await pruneRateLimits(); // housekeeping: forget counters from windows that ended long ago
    const waiting = await prisma.feedback.groupBy({
      by: ["workspaceId"],
      _count: { _all: true },
      where: { classificationStatus: { in: ["PENDING", "FAILED"] }, classificationAttempts: { lt: MAX_ATTEMPTS } },
      orderBy: { _count: { workspaceId: "desc" } },
      take: MAX_WORKSPACES_PER_RUN,
    });
    const results = [];
    for (const w of waiting) {
      const ctx = systemContext(w.workspaceId);
      const classification = await classifyPending(w.workspaceId, 10);
      const embeddings = await backfillEmbeddings(ctx, 50);
      results.push({ workspaceId: w.workspaceId, classification, embeddings });
    }
    return ok({ workspaces: results.length, results });
  } catch (err) {
    return errorResponse(err);
  }
}
