import { prisma } from "@/lib/prisma";
import { AUDIT_LABELS, type AuditType } from "@/lib/audit";
import { forbidden } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { describeDevice } from "@/lib/user-agent";
import type { AuthContext } from "@/lib/session";

export interface AuditView {
  id: string;
  type: string;
  label: string;
  who: string;
  detail: string;
  ip: string;
  device: string;
  at: Date;
}

const detailOf = (meta: unknown): string => {
  if (!meta || typeof meta !== "object") return "";
  return Object.entries(meta as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");
};

const toView = (e: { id: string; type: string; actorEmail: string | null; meta: unknown; ip: string; userAgent: string; createdAt: Date }): AuditView => ({
  id: e.id,
  type: e.type,
  label: AUDIT_LABELS[e.type as AuditType] ?? e.type,
  who: e.actorEmail ?? "System",
  detail: detailOf(e.meta),
  ip: e.ip,
  device: e.userAgent ? describeDevice(e.userAgent) : "",
  at: e.createdAt,
});

/** The whole workspace's trail. Admins only, and always limited to the admin's OWN workspace. */
export async function listWorkspaceAudit(ctx: AuthContext, opts: { limit?: number } = {}): Promise<AuditView[]> {
  if (!can(ctx.role, "members:manage")) throw forbidden();
  const rows = await prisma.auditEvent.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: "desc" }, take: Math.min(opts.limit ?? 100, 200) });
  return rows.map(toView);
}

/** Just the caller's own activity: what happened on their account. */
export async function listMyActivity(ctx: AuthContext, limit = 15): Promise<AuditView[]> {
  const rows = await prisma.auditEvent.findMany({ where: { workspaceId: ctx.workspaceId, userId: ctx.userId }, orderBy: { createdAt: "desc" }, take: Math.min(limit, 50) });
  return rows.map(toView);
}
