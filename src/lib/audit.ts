import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestMeta, type RequestMeta } from "@/lib/request-meta";

/** Everything that is written to the security trail. Plain words for people are in AUDIT_LABELS. */
export const AUDIT_LABELS = {
  ACCOUNT_CREATED: "Account created",
  EMAIL_VERIFIED: "Email confirmed",
  SIGN_IN: "Signed in",
  SIGN_IN_FAILED: "Failed sign-in attempt",
  PASSWORD_CHANGED: "Password changed",
  PASSWORD_RESET_REQUESTED: "Password reset requested",
  PASSWORD_RESET_COMPLETED: "Password reset with emailed link",
  PASSWORD_SET_BY_ADMIN: "Temporary password set by an admin",
  TWO_FACTOR_ENABLED: "Two-factor authentication turned on",
  TWO_FACTOR_DISABLED: "Two-factor authentication turned off",
  RECOVERY_CODE_USED: "Recovery code used to sign in",
  RECOVERY_CODES_REGENERATED: "New recovery codes created",
  SESSION_REVOKED: "Device signed out",
  OTHER_SESSIONS_REVOKED: "All other devices signed out",
  MEMBER_ADDED: "Member added",
  MEMBER_ROLE_CHANGED: "Member role changed",
  MEMBER_REMOVED: "Member removed",
} as const;
export type AuditType = keyof typeof AUDIT_LABELS;

export interface AuditInput {
  workspaceId: string;
  /** The person the event is about / who did it. */
  userId?: string | null;
  actorEmail?: string | null;
  type: AuditType;
  /** Small, non-secret details ("method": "google", "role": "ANALYST"). Never passwords, codes or tokens. */
  meta?: Record<string, string | number | boolean | null>;
  /** Defaults to the current request. */
  request?: RequestMeta;
}

const RETENTION_DAYS = 180;

/**
 * Appends an event to the trail. It NEVER throws: a problem writing the log must not break signing in or any other action.
 */
export async function recordAudit(e: AuditInput): Promise<void> {
  try {
    const r = e.request ?? requestMeta();
    await prisma.auditEvent.create({
      data: {
        workspaceId: e.workspaceId,
        userId: e.userId ?? null,
        actorEmail: e.actorEmail ?? null,
        type: e.type,
        ip: r.ip,
        userAgent: r.userAgent,
        meta: e.meta ? (e.meta as Prisma.InputJsonValue) : undefined,
      },
    });
    // Housekeeping: now and then, drop events older than the retention period.
    if (Math.random() < 0.01) void prisma.auditEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - RETENTION_DAYS * 86_400_000) } } }).catch(() => {});
  } catch (err) {
    console.error("[audit] could not record event:", err instanceof Error ? err.message : err);
  }
}
