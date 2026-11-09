import type { AnalyticsQuery } from "@/lib/validations/analytics";

// Pure date/trend logic (no database access) so it can be unit-tested in isolation.

export const DAY = 86_400_000;
const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export interface Period {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  days: number;
}

/** `end` is exclusive. The previous period is the same length, immediately before `start`. */
export function resolvePeriod(q: Pick<AnalyticsQuery, "range" | "from" | "to">, now = new Date()): Period {
  let start: Date, end: Date;
  if (q.from && q.to) {
    start = startOfUtcDay(q.from);
    end = new Date(startOfUtcDay(q.to).getTime() + DAY);
  } else {
    const days = { "7d": 7, "30d": 30, "90d": 90 }[q.range];
    end = new Date(startOfUtcDay(now).getTime() + DAY); // includes today
    start = new Date(end.getTime() - days * DAY);
  }
  const len = end.getTime() - start.getTime();
  return { start, end, prevStart: new Date(start.getTime() - len), prevEnd: start, days: Math.round(len / DAY) };
}

export type TrendDirection = "up" | "down" | "flat" | "new";

/** Spike rule: at least 3 mentions now AND (brand new, or at least double the previous period). */
export function classifyTrend(count: number, previousCount: number): { direction: TrendDirection; spike: boolean } {
  const direction: TrendDirection =
    previousCount === 0 ? (count > 0 ? "new" : "flat") : count > previousCount ? "up" : count < previousCount ? "down" : "flat";
  const spike = count >= 3 && (previousCount === 0 || count >= previousCount * 2);
  return { direction, spike };
}
