import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHash, createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { showCodeOnScreen, verificationRequired } from "@/lib/verification-config";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as resend } from "@/app/api/auth/resend-verification/route";
import { addMember } from "@/services/workspace.service";
import { resolveGoogleUser } from "@/services/oauth.service";
import { requestPasswordResetLink, resetPasswordWithToken } from "@/services/password-reset.service";
import { CodeError, issueEmailCode, resendEmailCode, verifyEmailCode, MAX_CODE_ATTEMPTS } from "@/services/email-verification.service";

const BASE = "http://localhost:3000";
let n = 0;
const ip = () => `192.0.2.${++n % 250}`;
const post = (url: string, body: unknown, from = ip()) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": from }, body: JSON.stringify(body) });
const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/** A real sign-in through the Auth.js handler with either provider. */
async function signInWith(provider: "credentials" | "email-code", fields: Record<string, string>, from = ip()) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/${provider}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": from },
      body: new URLSearchParams({ csrfToken, ...fields, json: "true" }),
    }),
  );
  const url = new URL(res.headers.get("location") ?? BASE);
  return { signedIn: /authjs\.session-token=/.test(cookieHeader(res)), code: url.searchParams.get("code"), cookies: cookieHeader(res) };
}
const password = (email: string, pw: string, from?: string) => signInWith("credentials", { email, password: pw }, from);
const withCode = (email: string, code: string, from?: string) => signInWith("email-code", { email, code }, from);

/** `next dev`, no email server: confirmation is required and the code comes back on screen. */
const devMode = () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
  vi.stubEnv("SMTP_HOST", "");
};
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

describe("when is confirmation required?", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("by default, everywhere except production without an email service", () => {
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(verificationRequired()).toBe(true);
    vi.stubEnv("NODE_ENV", "test");
    expect(verificationRequired()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(verificationRequired()).toBe(false); // no way to deliver a code, so asking for one would lock everyone out
  });

  it("required in production as soon as an email service exists", () => {
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@example.com>");
    expect(verificationRequired()).toBe(true);
  });

  it('REQUIRE_EMAIL_VERIFICATION="false" turns it off, even with email configured', () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@example.com>");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "false");
    expect(verificationRequired()).toBe(false);
  });

  it("the code is shown on screen only under `next dev` with no email service", () => {
    vi.stubEnv("SMTP_HOST", "");
    for (const env of ["production", "test"]) {
      vi.stubEnv("NODE_ENV", env);
      expect(showCodeOnScreen()).toBe(false);
    }
    vi.stubEnv("NODE_ENV", "development");
    expect(showCodeOnScreen()).toBe(true);
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "x@y.test");
    expect(showCodeOnScreen()).toBe(false);
  });
});

describe("sign-up: account created, then a 6-digit code must be entered", () => {
  const body = { name: "Grace Hopper", email: "grace@navy.test", password: "Compiler-1952x", workspaceName: "Navy" };
  const signUp = async (extra: Partial<typeof body> = {}) => {
    const res = await register(post("/api/auth/register", { ...body, ...extra }));
    return { res, data: (await res.json()).data };
  };
  beforeEach(async () => {
    await resetDb();
    devMode();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("creates the account and returns a 6-digit code (on screen, development only); the person is NOT signed in", async () => {
    const { res, data } = await signUp();
    expect(res.status).toBe(201);
    expect(data.verificationRequired).toBe(true);
    expect(data.devCode).toMatch(/^\d{6}$/);
    const user = await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe(Role.ADMIN);
  });

  it("the code is never handed back outside local development", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const { data } = await signUp({ email: "quiet@navy.test" });
    expect(data.verificationRequired).toBe(true);
    expect(data.devCode).toBeUndefined();
  });

  it("stores a keyed hash of the code, never the code, and it lasts 10 minutes", async () => {
    const { data } = await signUp();
    const user = await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } });
    const [row] = await testPrisma.emailVerificationToken.findMany();
    expect(row!.tokenHash).toBe(createHmac("sha256", process.env.AUTH_SECRET!).update(`${user.id}:${data.devCode}`).digest("hex"));
    expect(row!.tokenHash).not.toBe(createHash("sha256").update(data.devCode).digest("hex")); // a plain hash would fall to a million-guess search
    expect(row!.tokenHash).not.toContain(data.devCode);
    const minutes = (row!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(9.5);
    expect(minutes).toBeLessThanOrEqual(10);
  });

  it("the password cannot sign in yet: a RIGHT password is told to confirm, a wrong one just gets the ordinary error", async () => {
    await signUp();
    expect(await password(body.email, "not-the-password-1", "192.0.2.201")).toMatchObject({ signedIn: false, code: "credentials" });
    expect(await password(body.email, body.password, "192.0.2.201")).toMatchObject({ signedIn: false, code: "email_not_verified" });
  });

  it("being told to confirm is not a failed attempt, so it never pauses sign-in", async () => {
    await signUp();
    for (let i = 0; i < 8; i++) expect((await password(body.email, body.password, "192.0.2.202")).code).toBe("email_not_verified");
  });

  it("the RIGHT code confirms the account AND signs the person in", async () => {
    const { data } = await signUp();
    const r = await withCode(body.email, data.devCode);
    expect(r.signedIn).toBe(true);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } })).emailVerifiedAt).not.toBeNull();
    expect(await testPrisma.emailVerificationToken.count()).toBe(0); // nothing left behind
    const session = await (await handlers.GET(new NextRequest(`${BASE}/api/auth/session`, { headers: { cookie: r.cookies } }))).json();
    expect(session.user.email).toBe(body.email);
  });

  it("afterwards the password works too", async () => {
    const { data } = await signUp();
    await withCode(body.email, data.devCode);
    expect((await password(body.email, body.password, "192.0.2.203")).signedIn).toBe(true);
  });

  it("a code works once", async () => {
    const { data } = await signUp();
    expect((await withCode(body.email, data.devCode)).signedIn).toBe(true);
    expect(await withCode(body.email, data.devCode)).toMatchObject({ signedIn: false, code: "invalid_code" });
  });

  it("a wrong code is refused; 5 wrong guesses destroy the code and the right one then no longer works either", async () => {
    const { data } = await signUp();
    const bad = wrong(data.devCode);
    for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) expect(await withCode(body.email, bad)).toMatchObject({ signedIn: false, code: "invalid_code" });
    expect((await withCode(body.email, bad)).code).toBe("too_many_attempts"); // the 5th wrong guess
    expect(await withCode(body.email, data.devCode)).toMatchObject({ signedIn: false, code: "code_expired" }); // must ask for a new one
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } })).emailVerifiedAt).toBeNull();
  });

  it("an expired code is refused", async () => {
    const { data } = await signUp();
    await testPrisma.emailVerificationToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await withCode(body.email, data.devCode)).toMatchObject({ signedIn: false, code: "code_expired" });
  });

  it("malformed codes are refused without touching the database", async () => {
    await signUp();
    for (const bad of ["", "12345", "1234567", "abcdef", "12 456", "١٢٣٤٥٦"]) expect((await withCode(body.email, bad)).code).toBe("invalid_code");
    expect((await testPrisma.emailVerificationToken.findFirstOrThrow()).attempts).toBe(0);
  });

  it("unknown emails get the same answer as a wrong code (no way to tell who has an account)", async () => {
    expect(await withCode("nobody@nowhere.test", "123456")).toMatchObject({ signedIn: false, code: "invalid_code" });
  });

  it("one person's code never confirms someone else", async () => {
    const a = await signUp({ email: "a@navy.test" });
    await signUp({ email: "b@navy.test" });
    expect(await withCode("b@navy.test", a.data.devCode)).toMatchObject({ signedIn: false });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: "b@navy.test" } })).emailVerifiedAt).toBeNull();
  });

  it("two simultaneous submissions of the right code: exactly one signs in", async () => {
    const { data } = await signUp();
    const results = await Promise.all([withCode(body.email, data.devCode), withCode(body.email, data.devCode)]);
    expect(results.filter((r) => r.signedIn)).toHaveLength(1);
  });

  it("guessing is capped per device: 15 attempts per 15 minutes, then sign-in by code is paused", async () => {
    const device = "198.51.100.77";
    for (let i = 0; i < 15; i++) await withCode(`ghost${i}@nowhere.test`, "123456", device);
    expect(await withCode("ghost-final@nowhere.test", "123456", device)).toMatchObject({ signedIn: false, code: "rate_limited" });
  });

  it("a mail server that is down does not break sign-up: the account exists, nothing leaks, and the page offers Resend", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@loop.test>");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { res, data } = await signUp({ email: "offline@navy.test" });
    expect(res.status).toBe(201);
    expect(data).toMatchObject({ verificationRequired: true, emailSent: false });
    expect(data.devCode).toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("with confirmation switched off, sign-up behaves as before: no code, signs in with the password", async () => {
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "false");
    const { data } = await signUp({ email: "plain@navy.test" });
    expect(data.verificationRequired).toBe(false);
    expect(await testPrisma.emailVerificationToken.count()).toBe(0);
    expect((await password("plain@navy.test", body.password, "192.0.2.230")).signedIn).toBe(true);
  });
});

describe("codes and resending", () => {
  let user: { id: string; name: string; email: string };
  beforeEach(async () => {
    await resetDb();
    user = (await makeWorkspace("Codes")).analyst;
    devMode();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a second request within 30 seconds does not make a new code (no inbox spam) and the first code still works", async () => {
    const first = await issueEmailCode(user);
    expect(first.devCode).toMatch(/^\d{6}$/);
    expect(await issueEmailCode(user)).toMatchObject({ sent: false, throttled: true });
    expect(await resendEmailCode(user.email)).toEqual({});
    await expect(verifyEmailCode(user.email, first.devCode!)).resolves.toMatchObject({ id: user.id });
  });

  it("after the pause, resending replaces the old code with a new one", async () => {
    const first = await issueEmailCode(user);
    await testPrisma.emailVerificationToken.updateMany({ data: { createdAt: new Date(Date.now() - 31_000) } });
    const second = await resendEmailCode(user.email);
    expect(second.devCode).toMatch(/^\d{6}$/);
    expect(await testPrisma.emailVerificationToken.count()).toBe(1);
    if (second.devCode !== first.devCode) await expect(verifyEmailCode(user.email, first.devCode!)).rejects.toBeInstanceOf(CodeError);
    await expect(verifyEmailCode(user.email, second.devCode!)).resolves.toMatchObject({ id: user.id });
  });

  it("only unconfirmed, existing addresses get a code", async () => {
    await testPrisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    expect(await resendEmailCode(user.email)).toEqual({});
    expect(await resendEmailCode("ghost@nowhere.test")).toEqual({});
    expect(await testPrisma.emailVerificationToken.count()).toBe(0);
  });

  it("the public answer is identical for unconfirmed, confirmed and unknown addresses", async () => {
    vi.stubEnv("NODE_ENV", "test"); // not local dev, so no code is shown
    const confirmed = (await makeWorkspace("Done")).viewer;
    await testPrisma.user.update({ where: { id: confirmed.id }, data: { emailVerifiedAt: new Date() } });
    const answers = [];
    for (const email of [user.email, confirmed.email, "ghost@nowhere.test"]) {
      const res = await resend(post("/api/auth/resend-verification", { email }));
      answers.push(JSON.stringify([res.status, await res.json()]));
    }
    expect(new Set(answers).size).toBe(1);
  });

  it("resend is limited to 10 requests an hour per device, then 429", async () => {
    const device = "198.51.100.88";
    for (let i = 0; i < 10; i++) expect((await resend(post("/api/auth/resend-verification", { email: `x${i}@nowhere.test` }, device))).status).toBe(202);
    expect((await resend(post("/api/auth/resend-verification", { email: "x11@nowhere.test" }, device))).status).toBe(429);
  });

  it("an already-confirmed account can never be signed in with a code", async () => {
    await testPrisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
    await expect(verifyEmailCode(user.email, "123456")).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("other ways an email becomes confirmed", () => {
  beforeEach(resetDb);
  afterEach(() => vi.unstubAllEnvs());

  it("an admin adding a teammate vouches for the address", async () => {
    const w = await makeWorkspace("Team");
    const member = await addMember({ userId: w.admin.id, workspaceId: w.ws.id, role: Role.ADMIN } as never, { name: "New Mate", email: "mate@team.test", role: Role.VIEWER, password: "Temp-pass-12345" });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: member.id } })).emailVerifiedAt).not.toBeNull();
  });

  it("signing in with Google confirms a new account", async () => {
    const created = await resolveGoogleUser({ email: "new@goog.test", email_verified: true, name: "New G" });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: created.id } })).emailVerifiedAt).not.toBeNull();
  });

  it("Google confirming an account someone ELSE registered in advance replaces that person's password (pre-hijacking defence)", async () => {
    const squatted = (await makeWorkspace("Squat")).analyst; // registered by an attacker, password "Password123", never confirmed
    await resolveGoogleUser({ email: squatted.email, email_verified: true, name: "Real Owner" });
    const after = await testPrisma.user.findUniqueOrThrow({ where: { id: squatted.id } });
    expect(after.emailVerifiedAt).not.toBeNull();
    expect(after.passwordChangedAt).not.toBeNull(); // old sessions end
    expect(await bcrypt.compare("Password123", after.passwordHash)).toBe(false); // the attacker's password no longer works
  });

  it("Google leaves an already-confirmed account's password alone", async () => {
    const u = (await makeWorkspace("Keep")).analyst;
    await testPrisma.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } });
    await resolveGoogleUser({ email: u.email, email_verified: true, name: "Keep" });
    expect(await bcrypt.compare("Password123", (await testPrisma.user.findUniqueOrThrow({ where: { id: u.id } })).passwordHash)).toBe(true);
  });

  it("resetting a password with the emailed link confirms the address too", async () => {
    const u = (await makeWorkspace("Reset")).analyst;
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    const url = (await requestPasswordResetLink(u.email)).devResetUrl!;
    await resetPasswordWithToken(new URL(url).searchParams.get("token")!, "Fresh-pass-12345");
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: u.id } })).emailVerifiedAt).not.toBeNull();
  });
});
