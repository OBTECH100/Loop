import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Encrypts small secrets (the authenticator secret) before they reach the database, so a copy of the database alone does not
 * reveal them. AES-256-GCM with a key derived from AUTH_SECRET: tampering is detected, and each value has its own random IV.
 * Changing AUTH_SECRET makes existing encrypted values unreadable (people would set two-factor up again), so keep it stable.
 */
const material = () => process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "insecure-development-secret";
const key = () => Buffer.from(hkdfSync("sha256", material(), "loop-secrets", "totp-secret-v1", 32));
const b64 = (b: Buffer) => b.toString("base64url");

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${b64(iv)}.${b64(cipher.getAuthTag())}.${b64(ct)}`;
}

/** Throws if the value was altered or was encrypted with a different AUTH_SECRET. */
export function decryptSecret(token: string): string {
  const [version, iv, tag, ct] = token.split(".");
  if (version !== "v1" || !iv || !tag || !ct) throw new Error("Unrecognised secret format.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}
