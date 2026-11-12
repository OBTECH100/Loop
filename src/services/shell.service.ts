import { prisma } from "@/lib/prisma";
import type { AuthContext } from "@/lib/session";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getTrends } from "@/services/analytics.service";

/** Real signals for the header's notification bell. Nothing here is invented. */
export async function getShellSignals(ctx: AuthContext) {
  const [newCount, trends] = await Promise.all([
    prisma.feedback.count({ where: { workspaceId: ctx.workspaceId, status: "NEW" } }),
    getTrends(ctx, analyticsQuerySchema.parse({ range: "30d" })),
  ]);
  return {
    newCount,
    spikes: trends.trending.filter((t) => t.spike).map((t) => ({ id: t.id, name: t.name, change: t.change })),
  };
}
export type ShellSignals = Awaited<ReturnType<typeof getShellSignals>>;
