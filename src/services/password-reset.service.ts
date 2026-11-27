import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { describeMailError, mailConfigured, sendPasswordResetEmail } from "@/lib/mailer";
import { requestPasswordReset } from "@/services/password.service";

const BCRYPT_COST = 12;
export const RESET_TOKEN_MINUTES = 60;

/** Only this hash is stored, so a copy of the database contains no usable reset links. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The address links point at. Taken from configuration, never from the request, so a forged Host header cannot make LOOP
 * email someone a link to another website.
 *
 * One exception, for `next dev` only: when the request really came from localhost, use that exact address. Otherwise a
 * port that differs from AUTH_URL (for example the app on 3001 because 3000 is busy) gives a link that cannot be reached.
 */
export function appBaseUrl(requestOrigin?: string): string {
  if (process.env.NODE_ENV === "development" && requestOrigin) {
    try {
      const url = new URL(requestOrigin);
      if (LOCAL_HOSTS.has(url.hostname)) return url.origin;
    } catch {
      /* not a URL: fall through to configuration */
    }
  }
  const raw =
    process.env.AUTH_URL ??
    process.env.NEXTAUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined) ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ??
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/**
 * Public. Always completes without telling the caller whether the email has an account.
 *  - Email service configured: emails a one-hour, single-use link.
 *  - Not configured (or sending failed): falls back to the admin-assisted request, so the person is never stuck.
 *  - Local development only: also returns the link so it can be tested without an email server.
 */
export async function requestPasswordResetLink(email: string, requestOrigin?: string): Promise<{ devResetUrl?: string }> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
  if (!user) return {};

  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }), // one live link at a time
    prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000) },
    }),
  ]);
  const url = `${appBaseUrl(requestOrigin)}/reset-password?token=${token}`;

  if (mailConfigured()) {
    try {
      await sendPasswordResetEmail({ to: user.email, name: user.name, url, expiresMinutes: RESET_TOKEN_MINUTES });
      return {};
    } catch (err) {
      console.error(`[mail] could not send the reset email (falling back to an admin request): ${describeMailError(err)}`);
    }
  }

  await requestPasswordReset(email); // the admin can still help
  // Only under `next dev`. Everywhere else (production, preview, tests) the answer is identical for every email.
  if (process.env.NODE_ENV === "development") {
    console.info(`[auth] No email service configured. Password reset link for ${email}:\n  ${url}`);
    return { devResetUrl: url };
  }
  return {};
}

const invalidLink = () => new ApiError(400, "INVALID_TOKEN", "This reset link is invalid or has expired. Please request a new one.");

/** Side-effect free check used by the reset page to decide between the form and a "link expired" message. */
export async function isResetTokenValid(token: string): Promise<boolean> {
  if (!token || token.length > 200) return false;
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) }, select: { usedAt: true, expiresAt: true } });
  return !!row && !row.usedAt && row.expiresAt > new Date();
}

/**
 * Sets a new password from a reset link. The link is claimed atomically (an UPDATE that only succeeds once), so two
 * simultaneous submissions cannot both win. Afterwards every other link is deleted and every signed-in session of this
 * user is ended (passwordChangedAt), because whoever knew the old password or held an old session must not keep access.
 */
export async function resetPasswordWithToken(token: string, newPassword: string): Promise<void> {
  const row = token && token.length <= 200 ? await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) }, select: { id: true, userId: true } }) : null;
  if (!row) throw invalidLink();
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw invalidLink();
    // The link went to the person's inbox, so using it also proves they control this email.
    const owner = await tx.user.findUniqueOrThrow({ where: { id: row.userId }, select: { emailVerifiedAt: true } });
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, passwordChangedAt: now, emailVerifiedAt: owner.emailVerifiedAt ?? now } });
    await tx.passwordResetToken.deleteMany({ where: { userId: row.userId, usedAt: null } });
    await tx.passwordResetRequest.updateMany({ where: { userId: row.userId, resolvedAt: null }, data: { resolvedAt: now } });
  });
}
