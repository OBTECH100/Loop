import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Time-based one-time passwords (RFC 6238), the codes shown by Google Authenticator, Microsoft Authenticator, Authy, 1Password
 * and similar apps. Implemented directly on Node's crypto: it is small, and there is nothing to trust beyond the standard.
 */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error("Invalid base32 character.");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** RFC 4226 HOTP: HMAC-SHA1 of the counter, dynamically truncated to `digits` digits. */
export function hotp(secret: Buffer, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const binary = ((mac[offset]! & 0x7f) << 24) | (mac[offset + 1]! << 16) | (mac[offset + 2]! << 8) | mac[offset + 3]!;
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export const stepAt = (timeMs: number) => Math.floor(timeMs / 1000 / TOTP_PERIOD);
export const totpAt = (secret: Buffer, timeMs = Date.now(), digits = TOTP_DIGITS) => hotp(secret, stepAt(timeMs), digits);

const sameText = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Checks a code against the current 30-second step and one step either side (clocks are never perfectly in sync).
 * `minStep` makes a code single-use: a step at or below the last accepted one is refused, so a code that was just used
 * (or shoulder-surfed) cannot be replayed within its validity window.
 */
export function verifyTotp(secret: Buffer, code: string, opts: { timeMs?: number; window?: number; minStep?: number | null } = {}): { ok: boolean; step?: number } {
  const given = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(given)) return { ok: false };
  const now = stepAt(opts.timeMs ?? Date.now());
  const window = opts.window ?? 1;
  let match: number | undefined;
  for (let step = now - window; step <= now + window; step++) {
    if (sameText(hotp(secret, step), given) && match === undefined) match = step; // keep scanning every step: constant work
  }
  if (match === undefined) return { ok: false };
  if (opts.minStep != null && match <= opts.minStep) return { ok: false };
  return { ok: true, step: match };
}

/** The address the QR code carries. Authenticator apps read the issuer and account name from it. */
export function otpauthUrl(secretBase32: string, account: string, issuer = "LOOP"): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`;
}
