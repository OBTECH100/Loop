import { prisma } from "@/lib/prisma";
import { ApiError, notFound } from "@/lib/errors";
import { recordAudit } from "@/lib/audit";
import { requestMeta, type RequestMeta } from "@/lib/request-meta";
import { describeDevice } from "@/lib/user-agent";
import type { AuthContext } from "@/lib/session";

/** Most devices kept signed in at once per person; signing in on an 21st quietly signs out the least recently used. */
export const MAX_SESSIONS = 20;
export { TOUCH_EVERY_MS } from "@/lib/session-constants";
const PURGE_AFTER_DAYS = 30;

/** Called at sign-in. The returned id goes into the session cookie, which is what ties a cookie to a revocable record. */
export async function createSession(userId: string, meta: RequestMeta = requestMeta()): Promise<string> {
  const row = await prisma.userSession.create({ data: { userId, ip: meta.ip, userAgent: meta.userAgent }, select: { id: true } });
  const overflow = await prisma.userSession.findMany({ where: { userId }, orderBy: { lastSeenAt: "desc" }, skip: MAX_SESSIONS, select: { id: true } });
  if (overflow.length) await prisma.userSession.deleteMany({ where: { id: { in: overflow.map((s) => s.id) } } });
  if (Math.random() < 0.02) void prisma.userSession.deleteMany({ where: { lastSeenAt: { lt: new Date(Date.now() - PURGE_AFTER_DAYS * 86_400_000) } } }).catch(() => {});
  return row.id;
}

export async function endSession(sessionId: string): Promise<void> {
  await prisma.userSession.deleteMany({ where: { id: sessionId } });
}

/** Ends every device this person is signed in on (password reset, admin-set password). */
export async function endAllSessions(userId: string): Promise<number> {
  return (await prisma.userSession.deleteMany({ where: { userId } })).count;
}

export interface SessionView {
  id: string;
  device: string;
  ip: string;
  createdAt: Date;
  lastSeenAt: Date;
  current: boolean;
}

/** The caller's own devices, newest activity first. Only ever the caller's: there is no way to ask for someone else's. */
export async function listSessions(ctx: AuthContext): Promise<SessionView[]> {
  const rows = await prisma.userSession.findMany({ where: { userId: ctx.userId }, orderBy: { lastSeenAt: "desc" } });
  return rows.map((r) => ({ id: r.id, device: describeDevice(r.userAgent), ip: r.ip, createdAt: r.createdAt, lastSeenAt: r.lastSeenAt, current: r.id === ctx.sessionId }));
}

export async function revokeSession(ctx: AuthContext, sessionId: string): Promise<void> {
  if (sessionId === ctx.sessionId) throw new ApiError(400, "CURRENT_SESSION", "That is the device you are using now. Use Sign out instead.");
  const row = await prisma.userSession.findFirst({ where: { id: sessionId, userId: ctx.userId }, select: { id: true, userAgent: true } }); // own sessions only
  if (!row) throw notFound("Session");
  await prisma.userSession.delete({ where: { id: row.id } });
  await recordAudit({ workspaceId: ctx.workspaceId, userId: ctx.userId, actorEmail: ctx.email, type: "SESSION_REVOKED", meta: { device: describeDevice(row.userAgent) } });
}

/** "Sign out everywhere else": keeps the device in use, ends the rest. Returns how many were ended. */
export async function revokeOtherSessions(ctx: AuthContext): Promise<number> {
  const { count } = await prisma.userSession.deleteMany({ where: { userId: ctx.userId, ...(ctx.sessionId ? { id: { not: ctx.sessionId } } : {}) } });
  if (count) await recordAudit({ workspaceId: ctx.workspaceId, userId: ctx.userId, actorEmail: ctx.email, type: "OTHER_SESSIONS_REVOKED", meta: { count } });
  return count;
}
