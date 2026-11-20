import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { hit, peek } from "@/lib/rate-limit";
import { LOGIN_EMAIL, LOGIN_EMAIL_IP, LOGIN_IP } from "@/lib/rate-limit-rules";

const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** One real sign-in attempt through the Auth.js handlers, from a given client address. */
async function attempt(email: string, password: string, ip = "203.0.113.5") {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        cookie: cookieHeader(csrfRes),
        "x-forwarded-for": ip,
        "X-Auth-Return-Redirect": "1",
      }, // the header next-auth/react sends: JSON {url} instead of a 302
      body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
    }),
  );
  const url = String(((await res.json().catch(() => ({}))) as { url?: string }).url ?? "");
  return { signedIn: /authjs\.session-token=/.test(cookieHeader(res)), limited: url.includes("code=rate_limited"), url };
}

let email: string;
beforeEach(async () => {
  await resetDb();
  email = (await makeWorkspace("Acme")).analyst.email; // password is "Password123"
});
const failTimes = async (n: number, who = email, ip?: string) => {
  for (let i = 0; i < n; i++) expect((await attempt(who, "wrong-password-1", ip)).signedIn).toBe(false);
};

describe("login rate limiting", () => {
  it("a wrong password is reported as an ordinary failure, not as rate limiting", async () => {
    const r = await attempt(email, "wrong-password-1");
    expect(r).toMatchObject({ signedIn: false, limited: false });
    expect(r.url).toContain("code=credentials");
  });

  it("after 5 failures from one place, even the CORRECT password is refused, without running the password check", async () => {
    await failTimes(5);
    const spy = vi.spyOn(bcrypt, "compare");
    const blocked = await attempt(email, "Password123");
    expect(blocked).toMatchObject({ signedIn: false, limited: true });
    expect(spy).not.toHaveBeenCalled(); // refused before the expensive hash comparison
    spy.mockRestore();
  });

  it("an attacker cannot lock the real user out: the same email from another address still signs in", async () => {
    await failTimes(5, email, "203.0.113.5"); // attacker
    expect((await attempt(email, "Password123", "203.0.113.5")).limited).toBe(true);
    expect(await attempt(email, "Password123", "198.51.100.77")).toMatchObject({ signedIn: true, limited: false }); // the victim
  });

  it("blocked attempts are not counted, so they do not extend the lockout", async () => {
    await failTimes(5);
    for (let i = 0; i < 3; i++) expect((await attempt(email, "wrong-password-1")).limited).toBe(true);
    expect((await peek(LOGIN_EMAIL_IP, `${email}|203.0.113.5`)).count).toBe(5);
  });

  it("a successful sign-in forgets earlier typos", async () => {
    await failTimes(4);
    expect((await attempt(email, "Password123")).signedIn).toBe(true);
    await failTimes(4);
    expect((await attempt(email, "Password123")).signedIn).toBe(true); // never reached 5 in a row
  });

  it("an unknown email is limited exactly like a real one, so the limit does not reveal which accounts exist", async () => {
    const ghost = "nobody@acme.test";
    await failTimes(5, ghost);
    const blockedGhost = await attempt(ghost, "anything-1234");
    await failTimes(5);
    const blockedReal = await attempt(email, "Password123");
    expect(blockedGhost).toMatchObject({ signedIn: false, limited: true });
    expect(blockedReal).toMatchObject({ signedIn: false, limited: true });
    expect(blockedGhost.url.replace(/callbackUrl[^&]*/, "")).toBe(blockedReal.url.replace(/callbackUrl[^&]*/, ""));
  });

  it("one address trying many accounts is stopped by the per-address limit", async () => {
    for (let i = 0; i < LOGIN_IP.limit; i++) await hit(LOGIN_IP, "203.0.113.5");
    expect(await attempt(email, "Password123", "203.0.113.5")).toMatchObject({ signedIn: false, limited: true });
    expect((await attempt(email, "Password123", "198.51.100.77")).signedIn).toBe(true); // other addresses unaffected
  });

  it("an attacker rotating addresses is stopped by the looser per-account backstop", async () => {
    for (let i = 0; i < LOGIN_EMAIL.limit; i++) await hit(LOGIN_EMAIL, email);
    expect(await attempt(email, "Password123", "192.0.2.200")).toMatchObject({ signedIn: false, limited: true });
  });

  it("the lockout ends when the window passes", async () => {
    await failTimes(5);
    expect((await attempt(email, "Password123")).limited).toBe(true);
    await testPrisma.$executeRawUnsafe(`UPDATE "RateLimit" SET "windowStart" = "windowStart" - interval '2 hours'`); // time passes
    expect((await attempt(email, "Password123")).signedIn).toBe(true);
  });

  it("malformed submissions are not counted as guesses", async () => {
    for (let i = 0; i < 10; i++) await attempt("not-an-email", "x");
    expect(await testPrisma.rateLimit.count()).toBe(0);
  });

  it("failed attempts are recorded against all three keys", async () => {
    await failTimes(2);
    expect((await peek(LOGIN_EMAIL_IP, `${email}|203.0.113.5`)).count).toBe(2);
    expect((await peek(LOGIN_IP, "203.0.113.5")).count).toBe(2);
    expect((await peek(LOGIN_EMAIL, email)).count).toBe(2);
  });
});
