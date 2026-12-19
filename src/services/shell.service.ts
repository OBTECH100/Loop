import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getTrends } from "@/services/analytics.service";
import { countOpenResetRequests } from "@/services/password.service";
import { can } from "@/lib/permissions";

/** Real signals for the header's notification bell. Nothing here is invented. */
export async function getShellSignals(ctx: AuthContext) {
  const [newCount, trends, resetRequests] = await Promise.all([
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, status: "NEW" } }),
    getTrends(ctx, analyticsQuerySchema.parse({ range: "30d" })),
    // Only admins can act on reset requests, so only they are told about them.
    can(ctx.role, "members:manage") ? countOpenResetRequests(ctx) : Promise.resolve(0),
  ]);
  return {
    newCount,
    resetRequests,
    spikes: trends.trending.filter((t) => t.spike).map((t) => ({ id: t.id, name: t.name, change: t.change })),
  };
}
export type ShellSignals = Awaited<ReturnType<typeof getShellSignals>>;
