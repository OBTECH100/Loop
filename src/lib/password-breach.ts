import { createHash } from "node:crypto";
import { ApiError } from "@/lib/errors";

/**
 * Refuses passwords that are known to be in the open, the ones attackers try first.
 *  1. A short built-in list of the most common passwords that would otherwise pass the length/letter/number rules.
 *  2. The Have I Been Pwned "range" service (k-anonymity): only the FIRST 5 characters of the password's SHA-1 leave the server,
 *     so the service never learns the password, or even which one was checked. If it cannot be reached the check is skipped,
 *     so a network problem never stops anyone signing up.
 * Switch the online part off with BREACH_CHECK="false".
 */
const COMMON = new Set([
  "password123", "password1234", "password12345", "passw0rd123", "qwerty12345", "qwerty123456", "welcome123", "welcome1234",
  "welcome12345", "letmein1234", "admin12345", "admin123456", "iloveyou123", "1234567890a", "abcd123456", "changeme123",
  "football123", "monkey12345", "dragon12345", "sunshine123", "princess123", "trustno1234", "master12345", "login123456",
]);

export async function isPasswordBreached(password: string): Promise<boolean> {
  if (COMMON.has(password.toLowerCase())) return true;
  if (process.env.BREACH_CHECK === "false") return false;
  const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 2500);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" }, // pads the answer so its size reveals nothing
      signal: abort.signal,
      cache: "no-store",
    });
    if (!res.ok) return false;
    return (await res.text()).split("\n").some((line) => {
      const [hashSuffix, count] = line.trim().split(":");
      return hashSuffix === suffix && Number(count) > 0; // padded filler rows have a count of 0
    });
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Throws a field error the forms already know how to show. `field` is the name of the password input. */
export async function assertPasswordNotBreached(password: string, field = "password"): Promise<void> {
  if (await isPasswordBreached(password)) {
    const message = "That password has appeared in a known data breach or is far too common. Please choose a different one.";
    throw new ApiError(400, "PASSWORD_BREACHED", message, { [field]: [message] });
  }
}
