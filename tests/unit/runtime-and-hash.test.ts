import { afterEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { isLocalRun } from "@/lib/runtime";
import { showCodeOnScreen, verificationRequired } from "@/lib/verification-config";
import { bcryptCost, costsMoreThanNeeded, hashPassword } from "@/lib/password-hash";

afterEach(() => vi.unstubAllEnvs());
const env = (e: Record<string, string>) => Object.entries(e).forEach(([k, v]) => vi.stubEnv(k, v));

describe("isLocalRun: is this someone's own computer?", () => {
  const cases: Array<[Record<string, string>, boolean, string]> = [
    [{ NODE_ENV: "development", AUTH_URL: "" }, true, "npm run dev"],
    [{ NODE_ENV: "production", AUTH_URL: "http://localhost:3000" }, true, "npm run fast on localhost"],
    [{ NODE_ENV: "production", AUTH_URL: "http://localhost:3001/" }, true, "another port"],
    [{ NODE_ENV: "production", AUTH_URL: "http://127.0.0.1:3000" }, true, "loopback address"],
    [{ NODE_ENV: "production", AUTH_URL: "https://loop.example.com" }, false, "a real deployment"],
    [{ NODE_ENV: "production", AUTH_URL: "" }, false, "production with no address"],
    [{ NODE_ENV: "production", AUTH_URL: "http://localhost.evil.example" }, false, "look-alike host"],
    [{ NODE_ENV: "production", AUTH_URL: "http://localhost:3000", VERCEL: "1" }, false, "never on Vercel"],
    [{ NODE_ENV: "test", AUTH_URL: "http://localhost:3000" }, false, "tests are not local runs unless they say so"],
  ];
  it.each(cases)("%j -> %s (%s)", (vars, expected) => {
    vi.stubEnv("VERCEL", "");
    env(vars);
    expect(isLocalRun()).toBe(expected);
  });
});

describe("running in production MODE on your own computer (npm run fast) keeps the development conveniences", () => {
  const local = () => env({ NODE_ENV: "production", AUTH_URL: "http://localhost:3000", SMTP_HOST: "", VERCEL: "" });

  it("verification stays required and the code is shown on screen when no email server exists", () => {
    local();
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
    expect(verificationRequired()).toBe(true);
    expect(showCodeOnScreen()).toBe(true);
  });

  it("a real deployment without an email service still skips verification and never shows a code", () => {
    env({ NODE_ENV: "production", AUTH_URL: "https://loop.example.com", SMTP_HOST: "", VERCEL: "1", REQUIRE_EMAIL_VERIFICATION: "" });
    expect(verificationRequired()).toBe(false);
    expect(showCodeOnScreen()).toBe(false);
  });

  it("with a real email server the code is never shown on screen, anywhere", () => {
    env({ NODE_ENV: "production", AUTH_URL: "http://localhost:3000", SMTP_HOST: "smtp.example.com", MAIL_FROM: "LOOP <a@b.test>", REQUIRE_EMAIL_VERIFICATION: "" });
    expect(showCodeOnScreen()).toBe(false);
    expect(verificationRequired()).toBe(true);
  });
});

describe("password hashing cost", () => {
  it("is 12 in real deployments and 10 on your own computer, and BCRYPT_COST overrides both", () => {
    env({ NODE_ENV: "production", AUTH_URL: "https://loop.example.com", VERCEL: "", BCRYPT_COST: "" });
    expect(bcryptCost()).toBe(12);
    env({ NODE_ENV: "development" });
    expect(bcryptCost()).toBe(10);
    vi.stubEnv("BCRYPT_COST", "11");
    expect(bcryptCost()).toBe(11);
  });

  it("hashes at the chosen cost and verifies normally", async () => {
    env({ NODE_ENV: "development", BCRYPT_COST: "" });
    const hash = await hashPassword("Some-password-123");
    expect(hash.startsWith("$2b$10$") || hash.startsWith("$2a$10$")).toBe(true);
    expect(await bcrypt.compare("Some-password-123", hash)).toBe(true);
  });

  it("recognises a hash that costs more than this machine needs, and ignores lower or invalid ones", async () => {
    env({ NODE_ENV: "development", BCRYPT_COST: "" });
    expect(costsMoreThanNeeded(await bcrypt.hash("x", 12))).toBe(true);
    expect(costsMoreThanNeeded(await bcrypt.hash("x", 10))).toBe(false);
    expect(costsMoreThanNeeded(await bcrypt.hash("x", 8))).toBe(false);
    expect(costsMoreThanNeeded("not-a-hash")).toBe(false);
    expect(costsMoreThanNeeded("")).toBe(false);
  });
});
