import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { createHash } from "node:crypto";
import { base32Decode, base32Encode, hotp, otpauthUrl, stepAt, totpAt, verifyTotp } from "@/lib/totp";
import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import { describeDevice } from "@/lib/user-agent";
import { assertSameOrigin } from "@/lib/csrf";
import { assertPasswordNotBreached, isPasswordBreached } from "@/lib/password-breach";
import { AUDIT_LABELS } from "@/lib/audit";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("authenticator codes (RFC 6238 / RFC 4226)", () => {
  const secret = Buffer.from("12345678901234567890", "ascii"); // the secret used by the RFC's own test table

  it.each([
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ])("matches the RFC 6238 test vector at t=%i", (t, expected) => {
    expect(hotp(secret, stepAt(t * 1000), 8)).toBe(expected);
    expect(totpAt(secret, t * 1000)).toBe(expected.slice(-6)); // the 6-digit code apps show is the last six digits
  });

  it("base32 round-trips and matches the RFC 4648 example, ignoring case, spaces and dashes", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("mzxw 6ytb-oi").toString()).toBe("foobar");
    for (const n of [1, 5, 20, 33]) {
      const buf = Buffer.from(Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256));
      expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
    }
    expect(() => base32Decode("not*base32")).toThrow();
  });

  it("accepts the current code and one step either side, but not two", () => {
    const now = 1_700_000_000_000;
    const at = (offsetSteps: number) => totpAt(secret, now + offsetSteps * 30_000);
    expect(verifyTotp(secret, at(0), { timeMs: now }).ok).toBe(true);
    expect(verifyTotp(secret, at(-1), { timeMs: now }).ok).toBe(true);
    expect(verifyTotp(secret, at(1), { timeMs: now }).ok).toBe(true);
    expect(verifyTotp(secret, at(-2), { timeMs: now }).ok).toBe(false);
    expect(verifyTotp(secret, at(2), { timeMs: now }).ok).toBe(false);
  });

  it("a code that was already used (same or earlier step) is refused: no replay", () => {
    const now = 1_700_000_000_000;
    const code = totpAt(secret, now);
    const first = verifyTotp(secret, code, { timeMs: now });
    expect(first.ok).toBe(true);
    expect(verifyTotp(secret, code, { timeMs: now, minStep: first.step }).ok).toBe(false);
    expect(verifyTotp(secret, totpAt(secret, now - 30_000), { timeMs: now, minStep: first.step }).ok).toBe(false);
  });

  it("rejects anything that is not exactly six digits, and tolerates a space in the middle", () => {
    const now = 1_700_000_000_000;
    const code = totpAt(secret, now);
    for (const bad of ["", "12345", "1234567", "abcdef", "12-456", "１２３４５６"]) expect(verifyTotp(secret, bad, { timeMs: now }).ok).toBe(false);
    expect(verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, { timeMs: now }).ok).toBe(true);
  });

  it("builds the address the QR code carries, with issuer, account and the secret", () => {
    const url = otpauthUrl("JBSWY3DPEHPK3PXP", "ada@example.com");
    expect(url).toBe("otpauth://totp/LOOP:ada%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=LOOP&algorithm=SHA1&digits=6&period=30");
  });
});

describe("encrypting the stored authenticator secret", () => {
  it("round-trips, never stores the plain text, and uses a fresh random IV each time", () => {
    const a = encryptSecret("JBSWY3DPEHPK3PXP");
    const b = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(a).toMatch(/^v1\./);
    expect(a).not.toContain("JBSWY3DPEHPK3PXP");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("detects tampering and refuses a different AUTH_SECRET", () => {
    const token = encryptSecret("JBSWY3DPEHPK3PXP");
    const parts = token.split(".");
    parts[3] = Buffer.from("tampered-ciphertext").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
    expect(() => decryptSecret("garbage")).toThrow();
    vi.stubEnv("AUTH_SECRET", "a-completely-different-secret-value-0123456789");
    expect(() => decryptSecret(token)).toThrow();
  });
});

describe("describeDevice", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36", "Chrome on Windows"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0", "Edge on Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15", "Safari on macOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1", "Safari on iOS"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36", "Chrome on Android"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0", "Firefox on Linux"],
    ["curl/8.5.0", "curl"],
    ["", "Unknown device"],
    ["totally-unknown-agent", "Unknown device"],
  ])("%s -> %s", (ua, label) => expect(describeDevice(ua)).toBe(label));
});

describe("cross-site request protection", () => {
  const req = (method: string, headers: Record<string, string> = {}, url = "https://loop.example.com/api/x") => new Request(url, { method, headers });

  it("never blocks reads", () => {
    for (const m of ["GET", "HEAD", "OPTIONS"]) expect(() => assertSameOrigin(req(m, { origin: "https://evil.example" }))).not.toThrow();
  });

  it("allows state changes from this site, in every form the browser may send it", () => {
    expect(() => assertSameOrigin(req("POST", { origin: "https://loop.example.com" }))).not.toThrow();
    expect(() => assertSameOrigin(req("DELETE", { origin: "https://loop.example.com", host: "loop.example.com" }))).not.toThrow();
    expect(() => assertSameOrigin(req("POST", { origin: "http://localhost:3001" }, "http://localhost:3001/api/x"))).not.toThrow();
    expect(() => assertSameOrigin(req("POST", { origin: "https://loop.example.com", "x-forwarded-host": "loop.example.com", host: "internal:3000" }, "http://internal:3000/api/x"))).not.toThrow();
    expect(() => assertSameOrigin(req("POST", { "sec-fetch-site": "same-origin" }))).not.toThrow();
  });

  it("allows non-browser callers that send no origin (curl, server to server, tests)", () => {
    expect(() => assertSameOrigin(req("POST"))).not.toThrow();
    expect(() => assertSameOrigin(req("POST", { "sec-fetch-site": "none" }))).not.toThrow();
  });

  it.each([
    ["another website", { origin: "https://evil.example" }],
    ["a look-alike host", { origin: "https://loop.example.com.evil.example" }],
    ["a different port", { origin: "https://loop.example.com:8443" }],
    ["the opaque 'null' origin", { origin: "null" }],
    ["junk", { origin: "not a url" }],
    ["fetch metadata cross-site", { "sec-fetch-site": "cross-site" }],
    ["fetch metadata same-site (a sibling subdomain)", { "sec-fetch-site": "same-site" }],
  ])("blocks a state change from %s with a 403", (_why, headers) => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) expect(() => assertSameOrigin(req(m, headers))).toThrowError(expect.objectContaining({ status: 403, code: "CROSS_SITE" }));
  });

  it("also accepts the address configured in AUTH_URL", () => {
    vi.stubEnv("AUTH_URL", "https://app.loop.example");
    expect(() => assertSameOrigin(req("POST", { origin: "https://app.loop.example" }, "http://internal:3000/api/x"))).not.toThrow();
  });
});

describe("breached and common passwords", () => {
  const sha1 = (p: string) => createHash("sha1").update(p).digest("hex").toUpperCase();

  it("refuses the most common passwords with no network at all", async () => {
    vi.stubEnv("BREACH_CHECK", "false");
    for (const p of ["Password123", "password1234", "QWERTY12345", "Welcome123"]) expect(await isPasswordBreached(p)).toBe(true);
    expect(await isPasswordBreached("a-long-unusual-passphrase-91")).toBe(false);
  });

  it("asks the breach service using ONLY the first 5 characters of the hash, and recognises a listed password", async () => {
    vi.stubEnv("BREACH_CHECK", "true");
    const pw = "Tr0ub4dor&3-sample";
    const h = sha1(pw);
    const seen: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), init });
      return new Response(`0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n${h.slice(5)}:42\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:0`);
    });
    expect(await isPasswordBreached(pw)).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`);
    expect(seen[0]!.url).not.toContain(h.slice(5)); // the rest of the hash never leaves
    expect(seen[0]!.url).not.toContain(pw);
    expect((seen[0]!.init?.headers as Record<string, string>)["Add-Padding"]).toBe("true");
  });

  it("padding rows (count 0) and passwords not in the list are fine", async () => {
    vi.stubEnv("BREACH_CHECK", "true");
    const pw = "another-Unlisted-pass-77";
    vi.stubGlobal("fetch", async () => new Response(`${sha1(pw).slice(5)}:0\r\n0018A45C4D1DEF81644B54AB7F969B88D65:9`));
    expect(await isPasswordBreached(pw)).toBe(false);
  });

  it("fails open: an unreachable or erroring service never blocks anyone", async () => {
    vi.stubEnv("BREACH_CHECK", "true");
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect(await isPasswordBreached("some-fine-password-12")).toBe(false);
    vi.stubGlobal("fetch", async () => new Response("nope", { status: 503 }));
    expect(await isPasswordBreached("some-fine-password-12")).toBe(false);
  });

  it("BREACH_CHECK=false never calls the network", async () => {
    vi.stubEnv("BREACH_CHECK", "false");
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    await isPasswordBreached("some-fine-password-12");
    expect(spy).not.toHaveBeenCalled();
  });

  it("raises a field error the forms already display", async () => {
    vi.stubEnv("BREACH_CHECK", "false");
    await expect(assertPasswordNotBreached("Password123", "newPassword")).rejects.toMatchObject({
      status: 400,
      code: "PASSWORD_BREACHED",
      details: { newPassword: [expect.stringMatching(/data breach/)] },
    });
    await expect(assertPasswordNotBreached("a-long-unusual-passphrase-91")).resolves.toBeUndefined();
  });
});

describe("audit labels", () => {
  it("every event type has a plain-words label", () => {
    for (const [type, label] of Object.entries(AUDIT_LABELS)) {
      expect(type).toMatch(/^[A-Z_]+$/);
      expect(label.length).toBeGreaterThan(5);
    }
  });
});
