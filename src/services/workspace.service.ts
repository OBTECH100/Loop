import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { uniqueSlug } from "@/lib/server-utils";
import type { AuthContext } from "@/lib/session";
import type { RegisterInput } from "@/lib/validations/auth";

const BCRYPT_COST = 12;
const memberSelect = { id: true, name: true, email: true, role: true, createdAt: true } as const;

/** Registration: workspace + ADMIN user are created atomically; a failure leaves nothing behind. */
export async function registerWorkspaceOwner(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  try {
    return await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({ data: { name: input.workspaceName, slug: uniqueSlug(input.workspaceName) } });
      const user = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash, role: Role.ADMIN, workspaceId: workspace.id },
        select: memberSelect,
      });
      return { workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug }, user };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflict("EMAIL_TAKEN", "An account with this email already exists.");
    }
    throw err;
  }
}

export async function getCurrentWorkspace(ctx: AuthContext) {
  const ws = await prisma.workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { id: true, name: true, slug: true, createdAt: true, _count: { select: { users: true, feedback: true } } },
  });
  if (!ws) throw notFound("Workspace");
  return ws;
}

export async function updateCurrentWorkspace(ctx: AuthContext, input: { name: string }) {
  return prisma.workspace.update({
    where: { id: ctx.workspaceId },
    data: { name: input.name },
    select: { id: true, name: true, slug: true },
  });
}

export async function listMembers(ctx: AuthContext) {
  return prisma.user.findMany({ where: { workspaceId: ctx.workspaceId }, select: memberSelect, orderBy: { createdAt: "asc" } });
}

export async function addMember(ctx: AuthContext, input: { name: string; email: string; role: Role; password: string }) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  try {
    // workspaceId comes from the session, never from the request body.
    return await prisma.user.create({
      // An admin adding a teammate vouches for the address, so it counts as confirmed (they have no link to wait for).
      data: { name: input.name, email: input.email, role: input.role, passwordHash, workspaceId: ctx.workspaceId, emailVerifiedAt: new Date() },
      select: memberSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflict("EMAIL_TAKEN", "A user with this email already exists.");
    }
    throw err;
  }
}

async function findMemberInWorkspace(tx: Prisma.TransactionClient, ctx: AuthContext, memberId: string) {
  const member = await tx.user.findFirst({ where: { id: memberId, workspaceId: ctx.workspaceId }, select: memberSelect });
  if (!member) throw notFound("Member");
  return member;
}

async function assertNotLastAdmin(tx: Prisma.TransactionClient, ctx: AuthContext) {
  const admins = await tx.user.count({ where: { workspaceId: ctx.workspaceId, role: Role.ADMIN } });
  if (admins <= 1) throw badRequest("A workspace must keep at least one admin.");
}

export async function changeMemberRole(ctx: AuthContext, memberId: string, role: Role) {
  return prisma.$transaction(async (tx) => {
    const member = await findMemberInWorkspace(tx, ctx, memberId);
    if (member.role === Role.ADMIN && role !== Role.ADMIN) await assertNotLastAdmin(tx, ctx);
    return tx.user.update({ where: { id: member.id }, data: { role }, select: memberSelect });
  });
}

export async function removeMember(ctx: AuthContext, memberId: string) {
  if (memberId === ctx.userId) throw badRequest("You cannot remove yourself. Ask another admin.");
  await prisma.$transaction(async (tx) => {
    const member = await findMemberInWorkspace(tx, ctx, memberId);
    if (member.role === Role.ADMIN) await assertNotLastAdmin(tx, ctx);
    await tx.user.delete({ where: { id: member.id } });
  });
}
