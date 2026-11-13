import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";
import { resolvePeriod } from "@/lib/analytics-period";

/** Dashboard-only numbers that the shared analytics services do not already provide. */
export async function getDashboardExtras(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const base = { workspaceId: ctx.workspaceId, ...(q.channel && { channel: q.channel }) };
  const [needsReview, previousNeedsReview, recent] = await Promise.all([
    prisma.feedback.count({ where: { ...base, status: "NEW", submittedAt: { gte: p.start, lt: p.end } } }),
    prisma.feedback.count({ where: { ...base, status: "NEW", submittedAt: { gte: p.prevStart, lt: p.prevEnd } } }),
    prisma.feedback.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: { id: true, content: true, channel: true, createdAt: true, status: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 6,
    }),
  ]);
  return {
    needsReview,
    needsReviewChange:
      previousNeedsReview === 0 ? null : Math.round(((needsReview - previousNeedsReview) / previousNeedsReview) * 1000) / 10,
    recentActivity: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  };
}
