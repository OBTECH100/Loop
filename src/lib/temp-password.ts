import { randomInt } from "node:crypto";

// No look-alike characters (0/O, 1/l/I), so a temporary password can be read out or typed without mistakes.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;
const pick = (set: string) => set[randomInt(set.length)]!;

/** 12 random characters shown as xxxx-xxxx-xxxx. Always includes a letter and a digit, so it passes the password policy. */
export function generateTemporaryPassword(): string {
  const chars = Array.from({ length: 12 }, () => pick(ALL));
  chars[0] = pick(LETTERS);
  chars[randomInt(1, 12)] = pick(DIGITS);
  const s = chars.join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
