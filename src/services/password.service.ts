import bcrypt from "bcryptjs";
import { hashPassword } from "@/lib/password-hash";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError, notFound } from "@/lib/errors";
import { generateTemporaryPassword } from "@/lib/temp-password";
import type { AuthContext } from "@/lib/session";


/**
 * Public. Anyone can ask; the caller learns nothing about whether the email exists, and a user can only ever have
 * one open request, so repeating the call changes nothing.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, workspaceId: true } });
  if (!user) return;
  try {
    await prisma.passwordResetRequest.create({ data: { userId: user.id, workspaceId: user.workspaceId } });
  } catch (err) {
    // The partial unique index rejects a second open request for the same user. That is the intended outcome.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
  }
}

export async function listResetRequests(ctx: AuthContext) {
  const rows = await prisma.passwordResetRequest.findMany({
    where: { workspaceId: ctx.workspaceId, resolvedAt: null },
    select: { id: true, createdAt: true, user: { select: { id: true, name: true, email: true, role: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt.toISOString(), user: r.user }));
}

export async function countOpenResetRequests(ctx: AuthContext) {
  return prisma.passwordResetRequest.count({ where: { workspaceId: ctx.workspaceId, resolvedAt: null } });
}

/** Admin action: sets a new random password for the requester and closes the request. The password is returned once. */
export async function resolveResetRequest(ctx: AuthContext, id: string) {
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  return prisma.$transaction(async (tx) => {
    // The workspace comes from the session, so another workspace's request looks exactly like a missing one.
    const req = await tx.passwordResetRequest.findFirst({
      where: { id, workspaceId: ctx.workspaceId, resolvedAt: null },
      select: { id: true, user: { select: { id: true, name: true, email: true } } },
    });
    if (!req) throw notFound("Reset request");
    // passwordChangedAt ends any session the user already had: an admin only does this when the old password cannot be trusted.
    await tx.user.update({ where: { id: req.user.id }, data: { passwordHash, passwordChangedAt: new Date() } });
    await tx.passwordResetRequest.update({ where: { id: req.id }, data: { resolvedAt: new Date(), resolvedById: ctx.userId } });
    return { temporaryPassword, user: req.user };
  });
}

/** Admin action: close a request without changing anything (for example, it was a mistake). */
export async function dismissResetRequest(ctx: AuthContext, id: string) {
  const { count } = await prisma.passwordResetRequest.updateMany({
    where: { id, workspaceId: ctx.workspaceId, resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedById: ctx.userId },
  });
  if (!count) throw notFound("Reset request");
}

/** Signed-in people change their own password by proving the current one. */
export async function changeOwnPassword(ctx: AuthContext, input: { currentPassword: string; newPassword: string }) {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { passwordHash: true } });
  if (!user || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new ApiError(400, "WRONG_PASSWORD", "Your current password is not correct.", {
      currentPassword: ["Your current password is not correct."],
    });
  }
  await prisma.user.update({ where: { id: ctx.userId }, data: { passwordHash: await hashPassword(input.newPassword) } });
}
