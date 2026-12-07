import { apiFetch } from "@/lib/client-api";

/** Browser-side helper that works through the classification queue in rounds. Shared by the inbox banner and Settings. */
export interface BatchResult {
  processed: number;
  classified: number;
  failed: number;
  needsReview: number;
  remaining: number;
  rateLimited: boolean;
  retryAfterSeconds: number | null;
  stoppedEarly: "rate_limit" | "time" | null;
}

export interface LoopSummary {
  classified: number;
  failed: number;
  remaining: number;
  rateLimited: boolean;
  retryAfterSeconds: number | null;
}

export function humanDuration(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} seconds`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} minutes`;
  return `${Math.round(seconds / 3600)} hours`;
}

/** One sentence the user can act on. */
export function describeLoop(s: LoopSummary, finished: boolean): string {
  const base = `Classified ${s.classified}${s.failed ? `; ${s.failed} failed and will be retried or flagged for review` : ""}`;
  if (s.rateLimited) {
    const lead = s.classified === 0 ? `Nothing could be classified yet${s.failed ? `; ${s.failed} failed` : ""}` : base;
    const wait = s.retryAfterSeconds ? ` Try again in about ${humanDuration(s.retryAfterSeconds)}.` : " Try again in a little while.";
    return `${lead}. The AI provider's rate limit was reached (free tiers allow only a few requests per minute and per day), so ${s.remaining} ${s.remaining === 1 ? "item is" : "items are"} still waiting.${wait}`;
  }
  return finished ? `${base}.${s.remaining ? ` ${s.remaining} still waiting.` : ""}` : `${base}. ${s.remaining} left in the queue…`;
}

/**
 * Calls the classify endpoint repeatedly (each call does a small, time-boxed batch) until the queue is empty, the
 * provider rate-limits us, nothing more can be processed, or `maxRounds` is reached.
 */
export async function classifyUntilDone(opts: {
  remaining: number;
  maxRounds?: number;
  onProgress?: (s: LoopSummary) => void;
}): Promise<LoopSummary> {
  const sum: LoopSummary = { classified: 0, failed: 0, remaining: opts.remaining, rateLimited: false, retryAfterSeconds: null };
  for (let round = 0; round < (opts.maxRounds ?? 12) && sum.remaining > 0; round++) {
    const r = await apiFetch<BatchResult>("/api/ai/classify", { method: "POST", body: { limit: 25 } });
    sum.classified += r.classified;
    sum.failed += r.failed + r.needsReview;
    sum.remaining = r.remaining;
    sum.rateLimited = r.rateLimited;
    sum.retryAfterSeconds = r.retryAfterSeconds;
    opts.onProgress?.({ ...sum });
    if (r.rateLimited || r.processed === 0) break;
  }
  return sum;
}
