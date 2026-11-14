import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import type { AnalyticsQuery } from "@/lib/validations/analytics";
import { resolvePeriod } from "@/lib/analytics-period";

/** Dashboard-only numbers that the shared analytics services do not already provide. */
export async function getDashboardExtras(ctx: AuthContext, q: AnalyticsQuery, now = new Date()) {
  const p = resolvePeriod(q, now);
  const base = { workspaceId: ctx.workspaceId, ...(q.channel && { channel: q.channel }) };
  const [needsReview, previousNeedsReview, feedbackEver, members, reports] = await Promise.all([
    prisma.feedback.count({ where: { ...base, status: "NEW", submittedAt: { gte: p.start, lt: p.end } } }),
    prisma.feedback.count({ where: { ...base, status: "NEW", submittedAt: { gte: p.prevStart, lt: p.prevEnd } } }),
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId } }),
    prisma.user.count({ where: { workspaceId: ctx.workspaceId } }),
    prisma.report.count({ where: { workspaceId: ctx.workspaceId } }),
  ]);
  return {
    needsReview,
    needsReviewChange:
      previousNeedsReview === 0 ? null : Math.round(((needsReview - previousNeedsReview) / previousNeedsReview) * 1000) / 10,
    setup: { hasFeedback: feedbackEver > 0, hasTeammate: members > 1, hasReport: reports > 0 },
  };
}
