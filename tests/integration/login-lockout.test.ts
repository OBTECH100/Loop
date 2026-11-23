import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { requestPasswordResetLink } from "@/services/password-reset.service";
import { resetPasswordWithToken } from "@/services/password-reset.service";

const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/** A real sign-in through the Auth.js handler, from a chosen "device" (IP). */
async function login(email: string, password: string, ip: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": ip },
      body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
    }),
  );
  const cookies = cookieHeader(res);
  const url = new URL(res.headers.get("location") ?? BASE);
  return { signedIn: /authjs\.session-token=/.test(cookies), cookies, error: url.searchParams.get("error"), code: url.searchParams.get("code") };
}

describe("sign-in lockout (real Auth.js handler, real database)", () => {
  let user: { id: string; email: string };
  beforeAll(async () => {
    await resetDb();
    user = (await makeWorkspace("Lock")).analyst; // password "Password123"
  });

  it("five wrong guesses from one device pause sign-in; even the CORRECT password is then refused with a clear code", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await login(user.email, `wrong-guess-${i}`, "198.51.100.10");
      expect(r.signedIn).toBe(false);
      expect(r.code).toBe("credentials"); // an ordinary "wrong email or password"
    }
    const paused = await login(user.email, "Password123", "198.51.100.10");
    expect(paused.signedIn).toBe(false);
    expect(paused.code).toBe("rate_limited");
  });

  it("the real owner on another device is not locked out by someone else's guesses", async () => {
    const r = await login(user.email, "Password123", "198.51.100.11");
    expect(r.signedIn).toBe(true);
  });

  it("a correct sign-in wipes the failure count for that device", async () => {
    const ip = "198.51.100.12";
    for (let i = 0; i < 4; i++) await login(user.email, `nope-${i}`, ip);
    expect((await login(user.email, "Password123", ip)).signedIn).toBe(true); // 4 failures, then success
    for (let i = 0; i < 4; i++) expect((await login(user.email, `again-${i}`, ip)).code).toBe("credentials"); // counting restarted from zero
  });

  it("guessing across many accounts from one device is capped too (30 failures per 15 minutes)", async () => {
    const ip = "198.51.100.13";
    for (let i = 0; i < 30; i++) await login(`ghost${i}@spray.test`, "Password123", ip);
    const r = await login(`ghost-final@spray.test`, "Password123", ip);
    expect(r.code).toBe("rate_limited");
  });

  it("unknown emails and wrong passwords are counted the same way, so the lockout reveals nothing about which accounts exist", async () => {
    const ip = "198.51.100.14";
    for (let i = 0; i < 5; i++) await login("nobody@nowhere.test", "whatever-1", ip);
    expect((await login("nobody@nowhere.test", "whatever-1", ip)).code).toBe("rate_limited");
  });

  it("no limiter state or password ever appears in the session cookie", async () => {
    const r = await login(user.email, "Password123", "198.51.100.15");
    expect(r.signedIn).toBe(true);
    expect(decodeURIComponent(r.cookies)).not.toMatch(/Password123|rate/i);
  });
});

describe("after a password reset (real Auth.js handler)", () => {
  it("the new password signs in, the old one does not, and the session carries a sign-in time", async () => {
    await resetDb();
    const u = (await makeWorkspace("Fresh")).analyst;
    vi.stubEnv("NODE_ENV", "development");
    const token = new URL((await requestPasswordResetLink(u.email)).devResetUrl!).searchParams.get("token")!;
    vi.unstubAllEnvs();
    await resetPasswordWithToken(token, "Brand-new-pass-77");

    expect((await login(u.email, "Password123", "198.51.100.20")).signedIn).toBe(false);
    const ok = await login(u.email, "Brand-new-pass-77", "198.51.100.20");
    expect(ok.signedIn).toBe(true);

    const session = await (await handlers.GET(new NextRequest(`${BASE}/api/auth/session`, { headers: { cookie: ok.cookies } }))).json();
    expect(session.user.id).toBe(u.id);
    expect(session.authAt).toBeGreaterThan(Math.floor(Date.now() / 1000) - 60);
    const row = await testPrisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(session.authAt).toBeGreaterThanOrEqual(Math.floor(row.passwordChangedAt!.getTime() / 1000)); // so it is NOT treated as an old session
  });
});
