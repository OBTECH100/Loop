import { hashPassword } from "@/lib/password-hash";
import { randomBytes } from "node:crypto";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { uniqueSlug } from "@/lib/server-utils";
import { deriveWorkspaceName } from "@/lib/workspace-name";

export interface GoogleProfile {
  email?: string | null;
  email_verified?: boolean | null;
  name?: string | null;
}

/** Google must vouch for the address. Otherwise anyone could claim someone else's email and take over their account. */
export const isUsableGoogleProfile = (p: GoogleProfile): p is GoogleProfile & { email: string } =>
  typeof p.email === "string" && p.email.includes("@") && p.email_verified === true;

/**
 * Maps a verified Google identity to a LOOP user.
 *  - Known email  -> that user (so a teammate an admin already added can use Google too). No new workspace.
 *  - New email    -> a new workspace and an ADMIN user, exactly like registering.
 * Google people have no password; the stored hash is of random bytes nobody knows, so the password form can never match it.
 */
export async function resolveGoogleUser(profile: GoogleProfile & { email: string }): Promise<{ id: string; created: boolean }> {
  const email = profile.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } });
  if (existing) {
    if (!existing.emailVerifiedAt) {
      // Google just proved the real owner of this address is here. The account was made while the address was unconfirmed,
      // so whoever created it may not be the owner (someone could have registered another person's email in advance).
      // Replace the password with an unknown one and end any session, so only the proven owner keeps access.
      const unusable = await hashPassword(randomBytes(32).toString("hex"));
      await prisma.user.update({
        where: { id: existing.id },
        data: { emailVerifiedAt: new Date(), passwordHash: unusable, passwordChangedAt: new Date() },
      });
    }
    return { id: existing.id, created: false };
  }

  const name = (profile.name?.trim() || email.split("@")[0]!).slice(0, 80);
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  const workspaceName = deriveWorkspaceName(name, email);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({ data: { name: workspaceName, slug: uniqueSlug(workspaceName) } });
      return tx.user.create({ data: { name, email, passwordHash, role: Role.ADMIN, workspaceId: workspace.id, emailVerifiedAt: new Date() }, select: { id: true } });
    });
    return { id: user.id, created: true };
  } catch (err) {
    // Two first sign-ins at once: the other one won, so use its user.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
      return { id: winner.id, created: false };
    }
    throw err;
  }
}
