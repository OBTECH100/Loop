import { ClassificationStatus } from "@prisma/client";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { getAIRuntime } from "@/lib/ai";
import { AIOutputError, AIProviderError } from "@/lib/ai/errors";
import { classifyRequest } from "@/lib/ai/prompts";
import { withRetry } from "@/lib/ai/retry";
import { classificationSchema } from "@/lib/ai/schemas";
import { upsertEmbedding } from "@/lib/vector";
import { notFound } from "@/lib/errors";
import { ensureThemes, planThemes, replaceThemeLinks } from "@/services/theme-assignment";
import type { AuthContext } from "@/lib/session";

/** After this many failed attempts an item stops retrying automatically and waits for a human (NEEDS_REVIEW). */
export const MAX_ATTEMPTS = 3;
const CONCURRENCY = 3;

export type Outcome = "classified" | "failed" | "needs_review" | "skipped" | "rate_limited";
export interface ClassifyResult {
  id: string;
  outcome: Outcome;
  error?: string;
  /** For rate_limited: how long the provider asked us to wait. */
  retryAfterSeconds?: number;
}

/** Turns any failure into a short message that is safe to store and show (no keys, no stack traces). */
function describeFailure(err: unknown): string {
  if (err instanceof ZodError)
    return `The model's answer was not in the required format (${[...new Set(err.issues.map((i) => i.path.join(".") || "response"))].join(", ")}).`;
  if (err instanceof AIProviderError || err instanceof AIOutputError) return err.message.slice(0, 300);
  console.error("[classification] unexpected error", err);
  return "Unexpected error while classifying.";
}

/**
 * Classifies ONE item end to end: model call → Zod validation → embedding → theme assignment → a single
 * transaction that saves everything. Either all of it is stored or none of it is, so a bad model response can
 * never leave half-written data behind. Throws AIConfigError (before consuming an attempt) if no provider is set.
 */
export async function classifyOne(workspaceId: string, feedbackId: string, opts: { force?: boolean } = {}): Promise<ClassifyResult> {
  const runtime = getAIRuntime(); // throws AIConfigError first, so misconfiguration never burns attempts
  const row = await prisma.feedback.findFirst({
    where: { id: feedbackId, workspaceId },
    select: { id: true, content: true, channel: true, classificationStatus: true, classificationAttempts: true },
  });
  if (!row) throw notFound("Feedback");

  // Claim the item with a compare-and-swap on the attempt counter so two workers (cron + a click) never both process it.
  const claimable =
    opts.force ||
    ([ClassificationStatus.PENDING, ClassificationStatus.FAILED] as ClassificationStatus[]).includes(row.classificationStatus);
  if (!claimable || (!opts.force && row.classificationAttempts >= MAX_ATTEMPTS)) return { id: row.id, outcome: "skipped" };
  const claimed = await prisma.feedback.updateMany({
    where: { id: row.id, workspaceId, classificationAttempts: row.classificationAttempts },
    data: { classificationAttempts: opts.force ? 1 : row.classificationAttempts + 1 },
  });
  if (claimed.count === 0) return { id: row.id, outcome: "skipped" };
  const attempts = opts.force ? 1 : row.classificationAttempts + 1;

  try {
    const existing = await prisma.theme.findMany({ where: { workspaceId }, select: { name: true }, orderBy: { name: "asc" }, take: 60 });
    const raw = await withRetry(() =>
      runtime.llm.completeJson(
        classifyRequest({ content: row.content, channel: row.channel, existingThemes: existing.map((t) => t.name) }),
      ),
    );
    const result = classificationSchema.parse(raw); // nothing below runs on an unvalidated response

    const [vector] = await withRetry(() => runtime.embedder.embed([row.content]));
    const plan = await planThemes(prisma, {
      workspaceId,
      feedbackId: row.id,
      vector,
      model: runtime.embedder.model,
      themeSimilarity: runtime.embedder.themeSimilarity,
      suggested: result.themes,
    });

    const themeIds = [...plan.existingThemeIds, ...(await ensureThemes(prisma, workspaceId, plan.newThemeNames))];

    await prisma.$transaction(async (tx) => {
      await tx.feedback.updateMany({
        where: { id: row.id, workspaceId },
        data: {
          sentiment: result.sentiment,
          sentimentScore: result.sentimentScore,
          featureArea: result.featureArea,
          explanation: result.explanation,
          classificationStatus: ClassificationStatus.CLASSIFIED,
          classificationError: null,
          classifiedAt: new Date(),
        },
      });
      await upsertEmbedding(tx, { workspaceId, feedbackId: row.id, vector, model: runtime.embedder.model });
      await replaceThemeLinks(tx, { workspaceId, feedbackId: row.id }, themeIds);
    });
    return { id: row.id, outcome: "classified" };
  } catch (err) {
    if (err instanceof AIProviderError && err.status === 429) {
      // A rate limit or exhausted quota says nothing about THIS item, so it must not count as a failed attempt (otherwise
      // a burst on a free tier would push healthy items into NEEDS_REVIEW). Give the attempt back; the item stays queued.
      await prisma.feedback.updateMany({
        where: { id: row.id, workspaceId, classificationAttempts: attempts },
        data: { classificationAttempts: row.classificationAttempts },
      });
      return {
        id: row.id,
        outcome: "rate_limited",
        error: describeFailure(err),
        retryAfterSeconds: err.retryAfterMs ? Math.ceil(err.retryAfterMs / 1000) : undefined,
      };
    }
    const message = describeFailure(err);
    const status = attempts >= MAX_ATTEMPTS ? ClassificationStatus.NEEDS_REVIEW : ClassificationStatus.FAILED;
    await prisma.feedback.updateMany({
      where: { id: row.id, workspaceId },
      data: { classificationStatus: status, classificationError: message },
    });
    return { id: row.id, outcome: status === ClassificationStatus.NEEDS_REVIEW ? "needs_review" : "failed", error: message };
  }
}

const pendingWhere = (workspaceId: string) => ({
  workspaceId,
  classificationStatus: { in: [ClassificationStatus.PENDING, ClassificationStatus.FAILED] },
  classificationAttempts: { lt: MAX_ATTEMPTS },
});

/**
 * Works through the queue (oldest first). Bounded three ways so one request can never run away:
 *  - at most `runtime.maxBatch` items (small for rate-limited, free-tier providers),
 *  - it stops starting new items once `timeBudgetMs` has passed (a throttled provider can be slow),
 *  - it stops at the first provider rate-limit (429): more calls would only hit the same wall.
 * Items it did not reach stay queued and are picked up by the next run, the worker, or the "Classify now" button.
 */
export async function classifyPending(workspaceId: string, limit = 10, opts: { timeBudgetMs?: number } = {}) {
  const runtime = getAIRuntime();
  const budget = opts.timeBudgetMs ?? 45_000;
  const started = Date.now();
  const rows = await prisma.feedback.findMany({
    where: pendingWhere(workspaceId),
    orderBy: { createdAt: "asc" },
    take: Math.max(1, Math.min(limit, runtime.maxBatch)),
    select: { id: true },
  });
  const concurrency = runtime.maxBatch < 10 ? 1 : CONCURRENCY; // a rate-limited provider gets one request at a time
  const results: ClassifyResult[] = [];
  let stoppedEarly: "rate_limit" | "time" | null = null;
  for (let i = 0; i < rows.length; i += concurrency) {
    if (Date.now() - started >= budget) {
      stoppedEarly = "time";
      break;
    }
    results.push(...(await Promise.all(rows.slice(i, i + concurrency).map((r) => classifyOne(workspaceId, r.id)))));
    if (results.some((r) => r.outcome === "rate_limited")) {
      stoppedEarly = "rate_limit";
      break;
    }
  }
  const count = (o: Outcome) => results.filter((r) => r.outcome === o).length;
  const limited = results.find((r) => r.outcome === "rate_limited");
  return {
    processed: results.length,
    classified: count("classified"),
    failed: count("failed"),
    needsReview: count("needs_review"),
    skipped: count("skipped"),
    rateLimited: count("rate_limited") > 0,
    retryAfterSeconds: limited?.retryAfterSeconds ?? null,
    stoppedEarly,
    remaining: await prisma.feedback.count({ where: pendingWhere(workspaceId) }),
  };
}

export async function manualReclassify(ctx: AuthContext, feedbackId: string) {
  return classifyOne(ctx.workspaceId, feedbackId, { force: true });
}

export async function getQueueStats(ctx: AuthContext) {
  const [pending, needsReview] = await Promise.all([
    prisma.feedback.count({ where: pendingWhere(ctx.workspaceId) }),
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, classificationStatus: ClassificationStatus.NEEDS_REVIEW } }),
  ]);
  return { pending, needsReview };
}
