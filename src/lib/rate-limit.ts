import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { RateLimitError } from "@/lib/errors";

/**
 * Fixed-window rate limiting stored in PostgreSQL (the RateLimit table), not in memory: on Vercel every request may hit a
 * different serverless instance, so an in-memory counter would let an attacker simply be spread across instances.
 *
 * Keys are hashed, so neither emails nor IP addresses are stored. Every time comparison is done by the database in UTC,
 * so the result does not depend on the web server's clock or timezone.
 */

export interface RateRule {
  /** What is being limited, e.g. "login:pair". */
  scope: string;
  /** Who: an email, an IP address, or any other identifier. Hashed before it is stored. */
  id: string;
  limit: number;
  windowSec: number;
}

export const keyFor = (scope: string, id: string) => `${scope}:${createHash("sha256").update(id.trim().toLowerCase()).digest("hex").slice(0, 32)}`;

interface Row {
  count: number;
  retryAfter: number;
}

/** Counts one attempt and says whether it is still within the limit. */
export async function hit(rule: RateRule): Promise<{ allowed: boolean; count: number; retryAfterSec: number }> {
  const key = keyFor(rule.scope, rule.id);
  const rows = await prisma.$queryRaw<Row[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, timezone('UTC', now()) + make_interval(secs => ${rule.windowSec}::double precision))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= timezone('UTC', now()) THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= timezone('UTC', now())
                       THEN timezone('UTC', now()) + make_interval(secs => ${rule.windowSec}::double precision)
                       ELSE "RateLimit"."resetAt" END
    RETURNING "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("resetAt" - timezone('UTC', now())))))::int AS "retryAfter"`;
  const row = rows[0]!;
  // Housekeeping: now and then, remove counters whose window ended long ago. Never blocks or fails the request.
  if (Math.random() < 0.02) void prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < timezone('UTC', now()) - interval '1 day'`.catch(() => {});
  return { allowed: row.count <= rule.limit, count: row.count, retryAfterSec: row.retryAfter };
}

/** Looks without counting. Used by login, which only counts FAILED attempts. */
export async function isBlocked(rule: RateRule): Promise<{ blocked: boolean; retryAfterSec: number }> {
  const key = keyFor(rule.scope, rule.id);
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT "count", GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("resetAt" - timezone('UTC', now())))))::int AS "retryAfter"
    FROM "RateLimit" WHERE "key" = ${key} AND "resetAt" > timezone('UTC', now())`;
  const row = rows[0];
  return row && row.count >= rule.limit ? { blocked: true, retryAfterSec: row.retryAfter } : { blocked: false, retryAfterSec: 0 };
}

export async function clear(rule: Pick<RateRule, "scope" | "id">): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key: keyFor(rule.scope, rule.id) } });
}

/** For API routes: counts one attempt against every rule and throws a 429 (with Retry-After) if any is over its limit. */
export async function enforce(rules: RateRule[]): Promise<void> {
  let worst = 0;
  for (const rule of rules) {
    const r = await hit(rule);
    if (!r.allowed) worst = Math.max(worst, r.retryAfterSec);
  }
  if (worst) throw new RateLimitError(worst);
}

/** The caller's IP. Behind Vercel (or any proxy you run) the first X-Forwarded-For entry is the real client. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

// ---- Limits, in one place -------------------------------------------------------------------------------------------
const MIN = 60;
const HOUR = 60 * MIN;

/** Login counts failures only. Three keys so one attacker cannot lock a victim out from elsewhere, yet guessing is still capped. */
export const loginRules = (email: string, ip: string): RateRule[] => [
  { scope: "login:pair", id: `${email}|${ip}`, limit: 5, windowSec: 15 * MIN }, // 5 wrong guesses per person+device
  { scope: "login:email", id: email, limit: 20, windowSec: HOUR }, // many devices guessing one account
  { scope: "login:ip", id: ip, limit: 30, windowSec: 15 * MIN }, // one device trying many accounts
];

export const registerRules = (ip: string): RateRule[] => [{ scope: "register:ip", id: ip, limit: 10, windowSec: HOUR }];
export const forgotIpRules = (ip: string): RateRule[] => [{ scope: "forgot:ip", id: ip, limit: 10, windowSec: HOUR }];
export const forgotEmailRule = (email: string): RateRule => ({ scope: "forgot:email", id: email, limit: 3, windowSec: HOUR });
export const resetRules = (ip: string): RateRule[] => [{ scope: "reset:ip", id: ip, limit: 10, windowSec: 15 * MIN }];
