import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { describeMailError, mailConfigured, sendVerificationCodeEmail } from "@/lib/mailer";
import { isLocalRun } from "@/lib/runtime";
import { showCodeOnScreen } from "@/lib/verification-config";

export const CODE_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;
/** A new code is not sent more often than this, so "Resend" cannot be used to spam an inbox. */
export const RESEND_COOLDOWN_SEC = 30;

export type CodeFailure = "invalid" | "expired" | "too_many";
/** Thrown for every way a code can be refused. The sign-in provider turns `kind` into a message code for the screen. */
export class CodeError extends Error {
  constructor(public readonly kind: CodeFailure) {
    super(`email code ${kind}`);
    this.name = "CodeError";
  }
}

/**
 * Keyed hash, not a plain one: a 6-digit code has only a million possibilities, so anyone holding a copy of the database
 * could try them all against a plain SHA-256. Without the server secret they cannot. The user id is mixed in so the same
 * code for two people never collides.
 */
function codeHash(userId: string, code: string): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "insecure-development-secret";
  return createHmac("sha256", secret).update(`${userId}:${code}`).digest("hex");
}

export interface IssueResult {
  /** The email was handed to the mail server. */
  sent: boolean;
  /** `next dev` only, no email service: the code itself, so the flow can be tried locally. */
  devCode?: string;
  /** A code was sent a moment ago, so no new one was made. */
  throttled?: boolean;
}

/** Makes a fresh 6-digit code for this user (replacing any earlier one) and emails it. Never throws on mail trouble. */
export async function issueEmailCode(user: { id: string; name: string; email: string }): Promise<IssueResult> {
  const recent = await prisma.emailVerificationToken.findFirst({
    where: { userId: user.id, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_SEC * 1000) } },
    select: { id: true },
  });
  if (recent) return { sent: false, throttled: true }; // the code already sent is still valid

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash: codeHash(user.id, code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) },
    }),
  ]);

  if (mailConfigured()) {
    try {
      await sendVerificationCodeEmail({ to: user.email, name: user.name, code, expiresMinutes: CODE_MINUTES });
      return { sent: true };
    } catch (err) {
      console.error(`[mail] could not send the verification code to ${user.email}: ${describeMailError(err)}`);
      // While developing, never leave someone stuck on a misconfigured mail server: show the code here too.
      if (isLocalRun()) {
        console.info(`\n[auth] Verification code for ${user.email}:  ${code}\n`);
        return { sent: false, devCode: code };
      }
      return { sent: false };
    }
  }
  if (showCodeOnScreen()) {
    console.info(`\n[auth] No email service configured. Verification code for ${user.email}:  ${code}\n`);
    return { sent: false, devCode: code };
  }
  return { sent: false };
}

/** Public "send a new code". Says nothing about whether the email exists or is already confirmed. */
export async function resendEmailCode(email: string): Promise<{ devCode?: string }> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, emailVerifiedAt: true } });
  if (!user || user.emailVerifiedAt) return {};
  const { devCode } = await issueEmailCode(user);
  return devCode ? { devCode } : {};
}

/**
 * Checks a code and, if right, confirms the email. At most 5 wrong guesses per code (then it is destroyed and a new one
 * must be requested), it expires after 10 minutes, and it works once. Returns the user so the caller can sign them in.
 */
export async function verifyEmailCode(email: string, code: string): Promise<{ id: string; name: string; email: string }> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, emailVerifiedAt: true } });
  if (!user || user.emailVerifiedAt) throw new CodeError("invalid"); // unknown or already confirmed: same answer as a wrong code

  const token = await prisma.emailVerificationToken.findFirst({ where: { userId: user.id, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!token || token.expiresAt <= new Date()) throw new CodeError("expired");
  if (token.attempts >= MAX_CODE_ATTEMPTS) {
    await prisma.emailVerificationToken.deleteMany({ where: { id: token.id } });
    throw new CodeError("too_many");
  }

  const given = Buffer.from(codeHash(user.id, code), "hex");
  const stored = Buffer.from(token.tokenHash, "hex");
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
    const bumped = await prisma.emailVerificationToken.update({ where: { id: token.id }, data: { attempts: { increment: 1 } }, select: { attempts: true } });
    if (bumped.attempts >= MAX_CODE_ATTEMPTS) {
      await prisma.emailVerificationToken.deleteMany({ where: { id: token.id } });
      throw new CodeError("too_many");
    }
    throw new CodeError("invalid");
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    // Claimed with one UPDATE that can only succeed once, so two requests with the right code cannot both pass.
    const claimed = await tx.emailVerificationToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: now }, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new CodeError("expired");
    await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: now } });
    await tx.emailVerificationToken.deleteMany({ where: { userId: user.id } }); // the used code is no longer needed
  });
  return { id: user.id, name: user.name, email: user.email };
}
