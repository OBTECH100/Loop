import type { AuthContext } from "@/lib/session";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { getOverview } from "@/services/analytics.service";
import { aiEnabled } from "@/lib/ai";
import { countPendingClassification } from "@/services/classify.service";
import { getShellSignals } from "@/services/shell.service";
import type { AppAlert } from "@/lib/notifications";

/** Points of extra negative feedback (vs the previous period) before we call it a shift. */
const SENTIMENT_WARN_POINTS = 5;
const SENTIMENT_CRITICAL_POINTS = 10;

/**
 * Alerts for the notification centre. Every alert is calculated from the workspace's real data
 * (the same signals as the header bell, plus the 7-day sentiment change). Nothing here is invented.
 */
export async function getNotifications(ctx: AuthContext): Promise<AppAlert[]> {
  const [signals, overview] = await Promise.all([
    getShellSignals(ctx),
    getOverview(ctx, analyticsQuerySchema.parse({ range: "7d" })),
  ]);
  const alerts: AppAlert[] = [];

  for (const s of signals.spikes) {
    alerts.push({
      id: `spike:${s.id}:${s.change}`,
      kind: "spike",
      severity: "critical",
      title: `“${s.name}” is spiking`,
      body: `Mentions are up ${s.change} compared with the previous period.`,
      href: `/themes/${s.id}`,
    });
  }

  const change = overview.negativePctChangePoints;
  if (change !== null && change >= SENTIMENT_WARN_POINTS) {
    alerts.push({
      id: `sentiment:${Math.round(change)}`,
      kind: "sentiment",
      severity: change >= SENTIMENT_CRITICAL_POINTS ? "critical" : "warning",
      title: "Negative feedback is rising",
      body: `${overview.negativePct}% of classified feedback is negative, up ${change} points on the previous 7 days.`,
      href: "/analytics?range=7d&sentiment=NEGATIVE",
    });
  }

  if (signals.newCount > 0) {
    alerts.push({
      id: `review:${signals.newCount}`,
      kind: "review",
      severity: "info",
      title: `${signals.newCount.toLocaleString()} ${signals.newCount === 1 ? "item needs" : "items need"} review`,
      body: "New feedback is waiting in the inbox.",
      href: "/inbox?status=NEW",
    });
  }

  if (aiEnabled()) {
    const pending = await countPendingClassification(ctx);
    if (pending > 0) {
      alerts.push({
        id: `classify:${pending}`,
        kind: "classify",
        severity: "info",
        title: `${pending.toLocaleString()} ${pending === 1 ? "item is" : "items are"} not classified yet`,
        body: "Classify them with AI so themes, analytics and Ask LOOP have sentiment to work with.",
        href: "/inbox",
      });
    }
  }

  if (signals.resetRequests > 0) {
    alerts.push({
      id: `admin:${signals.resetRequests}`,
      kind: "admin",
      severity: "warning",
      title: `${signals.resetRequests} password reset ${signals.resetRequests === 1 ? "request is" : "requests are"} waiting`,
      body: "Set a temporary password so the person can log in again.",
      href: "/admin",
    });
  }

  return alerts;
}
