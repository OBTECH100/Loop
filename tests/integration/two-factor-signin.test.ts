import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Role } from "@prisma/client";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { base32Decode, totpAt } from "@/lib/totp";
import { beginTwoFactorSetup, confirmTwoFactor } from "@/services/two-factor.service";
import { listMyActivity } from "@/services/audit.service";

const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/** A real sign-in through the Auth.js handler, optionally with the second-factor code. */
async function signIn(email: string, password: string, ip: string, totp?: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": ip },
      body: new URLSearchParams({ csrfToken, email, password, ...(totp ? { totp } : {}), json: "true" }),
    }),
  );
  const url = new URL(res.headers.get("location") ?? BASE);
  const cookies = cookieHeader(res);
  return { signedIn: /authjs\.session-token=/.test(cookies), code: url.searchParams.get("code"), cookies };
}

type U = { id: string; email: string; name: string; role: Role; workspaceId: string };
const ctxOf = (u: U) => ({ userId: u.id, workspaceId: u.workspaceId, role: u.role, name: u.name, email: u.email, sessionId: null });

async function withTwoFactor(u: U) {
  const setup = await beginTwoFactorSetup(ctxOf(u));
  const secret = base32Decode(setup.secret);
  const { recoveryCodes } = await confirmTwoFactor(ctxOf(u), totpAt(secret));
  return { secret, recoveryCodes };
}
/** A currently valid code that is also newer than any used before (a test cannot wait 30 seconds between codes). */
const fresh = async (u: U, secret: Buffer) => {
  await testPrisma.user.update({ where: { id: u.id }, data: { totpLastStep: null } });
  return totpAt(secret);
};
const wrongCode = (right: string) => (right === "000000" ? "111111" : "000000");

describe("signing in to an account with two-factor authentication (real Auth.js handler)", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  let tf: Awaited<ReturnType<typeof withTwoFactor>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Factor");
    tf = await withTwoFactor(w.analyst);
  });

  it("the password alone does NOT sign in: the screen is told to ask for the code", async () => {
    expect(await signIn(w.analyst.email, "Password123", "198.51.100.1")).toMatchObject({ signedIn: false, code: "two_factor_required" });
  });

  it("asking for the code is not a failed attempt, so it never pauses sign-in", async () => {
    for (let i = 0; i < 8; i++) expect((await signIn(w.analyst.email, "Password123", "198.51.100.2")).code).toBe("two_factor_required");
  });

  it("a wrong password is still just a wrong password: it does not reveal that two-factor is on", async () => {
    expect(await signIn(w.analyst.email, "not-the-password", "198.51.100.3", await fresh(w.analyst, tf.secret))).toMatchObject({ signedIn: false, code: "credentials" });
  });

  it("password plus the right code signs in", async () => {
    const r = await signIn(w.analyst.email, "Password123", "198.51.100.4", await fresh(w.analyst, tf.secret));
    expect(r.signedIn).toBe(true);
  });

  it("password plus a WRONG code does not sign in", async () => {
    const right = await fresh(w.analyst, tf.secret);
    expect(await signIn(w.analyst.email, "Password123", "198.51.100.5", wrongCode(right))).toMatchObject({ signedIn: false, code: "invalid_two_factor" });
  });

  it("the same code cannot be used to sign in twice (no replay)", async () => {
    const code = await fresh(w.analyst, tf.secret);
    expect((await signIn(w.analyst.email, "Password123", "198.51.100.6", code)).signedIn).toBe(true);
    expect(await signIn(w.analyst.email, "Password123", "198.51.100.7", code)).toMatchObject({ signedIn: false, code: "invalid_two_factor" });
  });

  it("a recovery code signs in once and is then spent; its use is on the record", async () => {
    const [first, second] = tf.recoveryCodes;
    expect((await signIn(w.analyst.email, "Password123", "198.51.100.8", first)).signedIn).toBe(true);
    expect(await signIn(w.analyst.email, "Password123", "198.51.100.9", first)).toMatchObject({ signedIn: false, code: "invalid_two_factor" });
    expect((await signIn(w.analyst.email, "Password123", "198.51.100.10", second!.toUpperCase())).signedIn).toBe(true);
    expect((await listMyActivity(ctxOf(w.analyst))).filter((e) => e.type === "RECOVERY_CODE_USED")).toHaveLength(2);
  });

  it("guessing codes is capped: 5 wrong codes from one device pause sign-in, even for the right code afterwards", async () => {
    const ip = "198.51.100.11";
    const right = await fresh(w.analyst, tf.secret);
    for (let i = 0; i < 5; i++) expect((await signIn(w.analyst.email, "Password123", ip, wrongCode(right))).code).toBe("invalid_two_factor");
    expect(await signIn(w.analyst.email, "Password123", ip, right)).toMatchObject({ signedIn: false, code: "rate_limited" });
  });

  it("re-entering the password between guesses does NOT reset the count (otherwise the code could be guessed forever)", async () => {
    const ip = "198.51.100.12";
    const right = await fresh(w.analyst, tf.secret);
    for (let i = 0; i < 4; i++) {
      await signIn(w.analyst.email, "Password123", ip, wrongCode(right)); // a wrong code
      expect((await signIn(w.analyst.email, "Password123", ip)).code).toBe("two_factor_required"); // password alone, "resetting" nothing
    }
    expect((await signIn(w.analyst.email, "Password123", ip, wrongCode(right))).code).toBe("invalid_two_factor"); // the 5th wrong code
    expect((await signIn(w.analyst.email, "Password123", ip, right)).code).toBe("rate_limited");
  });

  it("someone on another device is not locked out by those guesses", async () => {
    const right = await fresh(w.analyst, tf.secret);
    for (let i = 0; i < 5; i++) await signIn(w.analyst.email, "Password123", "198.51.100.13", wrongCode(right));
    expect((await signIn(w.analyst.email, "Password123", "198.51.100.14", right)).signedIn).toBe(true);
  });

  it("accounts WITHOUT two-factor sign in exactly as before", async () => {
    expect((await signIn(w.viewer.email, "Password123", "198.51.100.15")).signedIn).toBe(true);
  });

  it("failed code attempts are written to the trail", async () => {
    await signIn(w.analyst.email, "Password123", "198.51.100.16", wrongCode(await fresh(w.analyst, tf.secret)));
    const failed = (await listMyActivity(ctxOf(w.analyst))).find((e) => e.type === "SIGN_IN_FAILED");
    expect(failed?.detail).toContain("wrong_second_factor");
  });
});

describe("a successful sign-in registers the device and notes it in the trail", () => {
  beforeEach(resetDb);

  it("creates a device record whose id is inside the session, and records how the person signed in", async () => {
    const w = await makeWorkspace("Devices");
    const r = await signIn(w.analyst.email, "Password123", "198.51.100.20");
    expect(r.signedIn).toBe(true);
    const sessions = await testPrisma.userSession.findMany({ where: { userId: w.analyst.id } });
    expect(sessions).toHaveLength(1);
    const session = await (await handlers.GET(new NextRequest(`${BASE}/api/auth/session`, { headers: { cookie: r.cookies } }))).json();
    expect(session.sid).toBe(sessions[0]!.id);
    const signIns = (await listMyActivity(ctxOf(w.analyst))).filter((e) => e.type === "SIGN_IN");
    expect(signIns).toHaveLength(1);
    expect(signIns[0]!.detail).toBe("method: credentials");
  });

  it("a wrong password is noted as a failed attempt for that account, without storing what was typed", async () => {
    const w = await makeWorkspace("Failed");
    await signIn(w.analyst.email, "very-wrong-guess-1", "198.51.100.21");
    const log = await testPrisma.auditEvent.findMany({ where: { userId: w.analyst.id, type: "SIGN_IN_FAILED" } });
    expect(log).toHaveLength(1);
    expect(JSON.stringify(log)).not.toContain("very-wrong-guess-1");
  });

  it("signing out removes that device, so the list stays truthful", async () => {
    const w = await makeWorkspace("SignOut");
    const r = await signIn(w.analyst.email, "Password123", "198.51.100.22");
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(1);
    const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`, { headers: { cookie: r.cookies } }));
    const { csrfToken } = await csrfRes.json();
    await handlers.POST(
      new NextRequest(`${BASE}/api/auth/signout`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie: `${r.cookies}; ${cookieHeader(csrfRes)}` },
        body: new URLSearchParams({ csrfToken, json: "true" }),
      }),
    );
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(0);
  });
});
