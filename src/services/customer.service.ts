import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { RECENT_DAYS, customerHealth, isGenericLabel, type CustomerHealth } from "@/lib/customer-health";
import type { AuthContext } from "@/lib/session";
import type { CustomersQuery } from "@/lib/validations/customers";

export interface CustomerRow {
  name: string;
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  unclassified: number;
  channels: number;
  lastReceived: string;
  recentTotal: number;
  recentNegative: number;
  recentPositive: number;
  health: CustomerHealth;
  reason: string;
  generic: boolean;
}

interface Raw {
  name: string;
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  unclassified: number;
  channels: number;
  lastReceived: Date | string;
  recentTotal: number;
  recentNegative: number;
  recentPositive: number;
}

const RANK: Record<CustomerHealth, number> = { at_risk: 0, watch: 1, happy: 3, unknown: 2 };
const MAX_GROUPS = 2000;

/** Feedback grouped by customer label (case-insensitive), with a health verdict from the last 30 days. */
export async function listCustomers(ctx: AuthContext, query: CustomersQuery, now = new Date()) {
  const since = new Date(now.getTime() - RECENT_DAYS * 86_400_000);
  const like = query.q
    ? Prisma.sql`AND lower("customerLabel") LIKE ${`%${query.q.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`}`
    : Prisma.empty;
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT (array_agg("customerLabel" ORDER BY "submittedAt" DESC))[1] AS name,
      count(*)::int AS total,
      (count(*) FILTER (WHERE sentiment = 'POSITIVE'))::int AS positive,
      (count(*) FILTER (WHERE sentiment = 'NEUTRAL'))::int AS neutral,
      (count(*) FILTER (WHERE sentiment = 'NEGATIVE'))::int AS negative,
      (count(*) FILTER (WHERE sentiment IS NULL))::int AS unclassified,
      count(DISTINCT channel)::int AS channels,
      max("submittedAt") AS "lastReceived",
      (count(*) FILTER (WHERE "submittedAt" >= ${since} AND "submittedAt" <= ${now}))::int AS "recentTotal",
      (count(*) FILTER (WHERE sentiment = 'NEGATIVE' AND "submittedAt" >= ${since} AND "submittedAt" <= ${now}))::int AS "recentNegative",
      (count(*) FILTER (WHERE sentiment = 'POSITIVE' AND "submittedAt" >= ${since} AND "submittedAt" <= ${now}))::int AS "recentPositive"
    FROM "Feedback"
    WHERE "workspaceId" = ${ctx.workspaceId} AND "customerLabel" IS NOT NULL AND btrim("customerLabel") <> '' ${like}
    GROUP BY lower(btrim("customerLabel"))
    LIMIT ${MAX_GROUPS}`;

  const all: CustomerRow[] = rows.map((r) => ({
    ...r,
    lastReceived: new Date(r.lastReceived).toISOString(),
    generic: isGenericLabel(r.name),
    ...customerHealth(r),
  }));
  const summary = {
    customers: all.length,
    atRisk: all.filter((c) => c.health === "at_risk").length,
    watch: all.filter((c) => c.health === "watch").length,
    happy: all.filter((c) => c.health === "happy").length,
  };
  const sorters: Record<CustomersQuery["sort"], (a: CustomerRow, b: CustomerRow) => number> = {
    risk: (a, b) =>
      RANK[a.health] - RANK[b.health] ||
      b.recentNegative - a.recentNegative ||
      b.lastReceived.localeCompare(a.lastReceived) ||
      a.name.localeCompare(b.name),
    volume: (a, b) => b.total - a.total || a.name.localeCompare(b.name),
    recent: (a, b) => b.lastReceived.localeCompare(a.lastReceived) || a.name.localeCompare(b.name),
  };
  const sorted = [...all].sort(sorters[query.sort]);
  const start = (query.page - 1) * query.pageSize;
  return {
    items: sorted.slice(start, start + query.pageSize),
    summary,
    page: query.page,
    pageSize: query.pageSize,
    total: sorted.length,
    totalPages: Math.max(1, Math.ceil(sorted.length / query.pageSize)),
  };
}
