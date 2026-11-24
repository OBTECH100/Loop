import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { mailConfigured, sendVerificationEmail } from "@/lib/mailer";
import { appBaseUrl } from "@/services/password-reset.service";

export const VERIFY_TOKEN_HOURS = 24;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const invalidLink = () => new ApiError(400, "INVALID_TOKEN", "This confirmation link is invalid or has expired. Request a new one from the sign-in page.");

export interface IssueResult {
  /** The email was handed to the mail server. */
  sent: boolean;
  /** `next dev` only, when no email service exists: the link, so the flow can be tried locally. */
  devUrl?: string;
}

/** Creates a fresh single-use link for this user (replacing any earlier one) and emails it. Never throws on mail trouble. */
export async function issueEmailVerification(user: { id: string; name: string; email: string }): Promise<IssueResult> {
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VERIFY_TOKEN_HOURS * 3_600_000) },
    }),
  ]);
  const url = `${appBaseUrl()}/verify-email?token=${token}`;

  if (mailConfigured()) {
    try {
      await sendVerificationEmail({ to: user.email, name: user.name, url, expiresHours: VERIFY_TOKEN_HOURS });
      return { sent: true };
    } catch (err) {
      console.error("[mail] could not send the verification email:", err instanceof Error ? err.message : err);
      return { sent: false };
    }
  }
  if (process.env.NODE_ENV === "development") {
    console.info(`[auth] No email service configured. Email confirmation link for ${user.email}:\n  ${url}`);
    return { sent: false, devUrl: url };
  }
  return { sent: false };
}

/** Public "send it again". Says nothing about whether the email exists or is already confirmed. */
export async function resendEmailVerification(email: string): Promise<{ devUrl?: string }> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, emailVerifiedAt: true } });
  if (!user || user.emailVerifiedAt) return {};
  const { devUrl } = await issueEmailVerification(user);
  return devUrl ? { devUrl } : {};
}

/**
 * Confirms the email behind a link. The link is claimed atomically (single UPDATE), so it works once even if two requests
 * race. Repeating a link that already confirmed this account is harmless and reports success, because the person's real
 * goal is achieved and email scanners or double-clicks often open a link twice.
 */
export async function verifyEmailWithToken(token: string): Promise<void> {
  if (!token || token.length > 200) throw invalidLink();
  const row = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, usedAt: true, user: { select: { emailVerifiedAt: true } } },
  });
  if (!row) throw invalidLink();
  if (row.usedAt && row.user.emailVerifiedAt) return; // already done with this very link
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.emailVerificationToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw invalidLink();
    await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: now } });
    await tx.emailVerificationToken.deleteMany({ where: { userId: row.userId, usedAt: null } });
  });
}
