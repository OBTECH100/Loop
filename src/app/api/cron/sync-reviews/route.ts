import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { withErrors } from "@/lib/api";
import { syncAllSources } from "@/services/review-source.service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false; // not configured: the job is switched off
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * Scheduled job: checks every connected app for new reviews. Call it every 15-30 minutes with
 * `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this header itself when CRON_SECRET is set).
 */
export const GET = withErrors(async (req) => {
  if (!authorised(req)) return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Not allowed." } }, { status: 401 });
  return NextResponse.json({ data: await syncAllSources() });
});
