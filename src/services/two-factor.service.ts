import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { recordAudit } from "@/lib/audit";
import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import { base32Decode, base32Encode, otpauthUrl, verifyTotp } from "@/lib/totp";
import type { AuthContext } from "@/lib/session";

const RECOVERY_COUNT = 10;
const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i: nothing to misread when written on paper

const normalizeRecovery = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");
const looksLikeRecovery = (code: string) => normalizeRecovery(code).length === 10 && !/^\d{6}$/.test(code.replace(/\s/g, ""));

/** Keyed, so a copy of the database cannot be used to work out which recovery codes exist. */
function recoveryHash(userId: string, code: string): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "insecure-development-secret";
  return createHmac("sha256", secret).update(`recovery:${userId}:${normalizeRecovery(code)}`).digest("hex");
}

function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_COUNT }, () => {
    const raw = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join("");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
}

async function storeRecoveryCodes(userId: string): Promise<string[]> {
  const codes = newRecoveryCodes();
  await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: recoveryHash(userId, c) })) }),
  ]);
  return codes;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: Date | null;
  recoveryCodesLeft: number;
}

export async function twoFactorStatus(userId: string): Promise<TwoFactorStatus> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpEnabledAt: true } });
  const left = user?.totpEnabledAt ? await prisma.recoveryCode.count({ where: { userId, usedAt: null } }) : 0;
  return { enabled: !!user?.totpEnabledAt, enabledAt: user?.totpEnabledAt ?? null, recoveryCodesLeft: left };
}

/** Step 1 of turning it on: make a secret and the QR code for the authenticator app. Nothing is enforced until step 2. */
export async function beginTwoFactorSetup(ctx: AuthContext): Promise<{ secret: string; otpauthUrl: string; qrDataUrl: string }> {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { totpEnabledAt: true } });
  if (user?.totpEnabledAt) throw new ApiError(409, "ALREADY_ENABLED", "Two-factor authentication is already on.");
  const secret = base32Encode(randomBytes(20));
  await prisma.user.update({ where: { id: ctx.userId }, data: { totpSecretEnc: encryptSecret(secret), totpEnabledAt: null, totpLastStep: null } });
  const url = otpauthUrl(secret, ctx.email);
  return { secret, otpauthUrl: url, qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 224, errorCorrectionLevel: "M" }) };
}

const invalidCode = () => new ApiError(400, "INVALID_CODE", "That code isn’t right. Check your authenticator app and try again.", { code: ["That code isn’t right. Check your authenticator app and try again."] });

/** Step 2: the person proves the app works by entering a code. Only then is it switched on, and recovery codes are issued once. */
export async function confirmTwoFactor(ctx: AuthContext, code: string): Promise<{ recoveryCodes: string[] }> {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { totpSecretEnc: true, totpEnabledAt: true } });
  if (!user) throw new ApiError(404, "NOT_FOUND", "Account not found.");
  if (user.totpEnabledAt) throw new ApiError(409, "ALREADY_ENABLED", "Two-factor authentication is already on.");
  if (!user.totpSecretEnc) throw new ApiError(400, "NOT_STARTED", "Start the setup first.");
  const check = verifyTotp(base32Decode(decryptSecret(user.totpSecretEnc)), code);
  if (!check.ok) throw invalidCode();
  await prisma.user.update({ where: { id: ctx.userId }, data: { totpEnabledAt: new Date(), totpLastStep: check.step } });
  const recoveryCodes = await storeRecoveryCodes(ctx.userId);
  await recordAudit({ workspaceId: ctx.workspaceId, userId: ctx.userId, actorEmail: ctx.email, type: "TWO_FACTOR_ENABLED" });
  return { recoveryCodes };
}

type SecondFactorUser = { id: string; totpSecretEnc: string | null; totpEnabledAt: Date | null; totpLastStep: number | null };

/**
 * Checks what a person typed as their second factor: a 6-digit authenticator code, or one recovery code. Each is single-use:
 *  - a code's 30-second step is recorded with ONE conditional UPDATE, so the same code can never be accepted twice, even by two
 *    requests racing;
 *  - a recovery code is marked used with one conditional UPDATE too.
 */
export async function verifySecondFactor(user: SecondFactorUser, input: string): Promise<{ ok: boolean; method?: "totp" | "recovery" }> {
  if (!user.totpEnabledAt || !user.totpSecretEnc) return { ok: false };
  const typed = input.trim();

  if (/^\d{3}\s?\d{3}$/.test(typed)) {
    const check = verifyTotp(base32Decode(decryptSecret(user.totpSecretEnc)), typed, { minStep: user.totpLastStep });
    if (!check.ok) return { ok: false };
    const claimed = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: check.step! } }] },
      data: { totpLastStep: check.step },
    });
    return claimed.count === 1 ? { ok: true, method: "totp" } : { ok: false };
  }

  if (looksLikeRecovery(typed)) {
    const claimed = await prisma.recoveryCode.updateMany({ where: { userId: user.id, codeHash: recoveryHash(user.id, typed), usedAt: null }, data: { usedAt: new Date() } });
    return claimed.count === 1 ? { ok: true, method: "recovery" } : { ok: false };
  }
  return { ok: false };
}

/** Sensitive changes ask for the password AND a current code, so a borrowed, unlocked laptop is not enough. */
async function reauthenticate(ctx: AuthContext, input: { password: string; code: string }) {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { id: true, passwordHash: true, totpSecretEnc: true, totpEnabledAt: true, totpLastStep: true } });
  if (!user || !user.totpEnabledAt) throw new ApiError(400, "NOT_ENABLED", "Two-factor authentication is not on.");
  if (!(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new ApiError(400, "WRONG_PASSWORD", "Your password is not correct.", { password: ["Your password is not correct."] });
  }
  const second = await verifySecondFactor(user, input.code);
  if (!second.ok) throw new ApiError(400, "INVALID_CODE", "That code isn’t right.", { code: ["That code isn’t right."] });
  return second;
}

export async function disableTwoFactor(ctx: AuthContext, input: { password: string; code: string }): Promise<void> {
  await reauthenticate(ctx, input);
  await prisma.$transaction([
    prisma.user.update({ where: { id: ctx.userId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } }),
    prisma.recoveryCode.deleteMany({ where: { userId: ctx.userId } }),
  ]);
  await recordAudit({ workspaceId: ctx.workspaceId, userId: ctx.userId, actorEmail: ctx.email, type: "TWO_FACTOR_DISABLED" });
}

export async function regenerateRecoveryCodes(ctx: AuthContext, input: { password: string; code: string }): Promise<{ recoveryCodes: string[] }> {
  await reauthenticate(ctx, input);
  const recoveryCodes = await storeRecoveryCodes(ctx.userId);
  await recordAudit({ workspaceId: ctx.workspaceId, userId: ctx.userId, actorEmail: ctx.email, type: "RECOVERY_CODES_REGENERATED" });
  return { recoveryCodes };
}
