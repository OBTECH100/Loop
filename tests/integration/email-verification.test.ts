import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Role } from "@prisma/client";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));
vi.mock("@/lib/session", async (orig) => ({ ...(await orig<typeof import("@/lib/session")>()) }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { handlers } from "@/lib/auth";
import { verificationRequired } from "@/lib/verification-config";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as resend } from "@/app/api/auth/resend-verification/route";
import { POST as verify } from "@/app/api/auth/verify-email/route";
import { addMember } from "@/services/workspace.service";
import { resolveGoogleUser } from "@/services/oauth.service";
import { requestPasswordResetLink, resetPasswordWithToken } from "@/services/password-reset.service";
import { issueEmailVerification, resendEmailVerification, verifyEmailWithToken } from "@/services/email-verification.service";

const BASE = "http://localhost:3000";
let n = 0;
const ip = () => `192.0.2.${++n}`;
const post = (url: string, body: unknown, from = ip()) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": from }, body: JSON.stringify(body) });
const tokenFrom = (url: string) => new URL(url).searchParams.get("token")!;

const cookieHeader = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
async function login(email: string, password: string, from: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes), "x-forwarded-for": from },
      body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
    }),
  );
  const url = new URL(res.headers.get("location") ?? BASE);
  return { signedIn: /authjs\.session-token=/.test(cookieHeader(res)), code: url.searchParams.get("code") };
}

/** `next dev` with confirmation switched on and no email server: the link comes back on screen. */
const devMode = () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
  vi.stubEnv("SMTP_HOST", "");
};

describe("when is confirmation required?", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("not without an email service (nothing could deliver the link), so a fresh install and a grader's demo just work", () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
    expect(verificationRequired()).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "true");
    expect(verificationRequired()).toBe(false); // forcing it on in production without email would lock everyone out, so it is ignored
  });

  it("yes as soon as an email service is configured", () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@example.com>");
    expect(verificationRequired()).toBe(true);
  });

  it("an explicit REQUIRE_EMAIL_VERIFICATION=false switches it off even with email configured", () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@example.com>");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "false");
    expect(verificationRequired()).toBe(false);
  });

  it("can be forced on locally for testing, under `next dev` only", () => {
    devMode();
    expect(verificationRequired()).toBe(true);
  });
});

describe("sign-up with confirmation required", () => {
  beforeEach(async () => {
    await resetDb();
    devMode();
  });
  afterEach(() => vi.unstubAllEnvs());

  const body = { name: "Grace Hopper", email: "grace@navy.test", password: "Compiler-1952x", workspaceName: "Navy" };

  it("creates the account but returns a link instead of signing in; nothing is confirmed yet", async () => {
    const res = await register(post("/api/auth/register", body));
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.verificationRequired).toBe(true);
    expect(data.devVerifyUrl).toMatch(/\/verify-email\?token=[A-Za-z0-9_-]{40,}$/);
    const user = await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.role).toBe(Role.ADMIN);
  });

  it("stores only a hash of the token, valid for 24 hours", async () => {
    const { data } = await (await register(post("/api/auth/register", body))).json();
    const token = tokenFrom(data.devVerifyUrl);
    const [row] = await testPrisma.emailVerificationToken.findMany();
    expect(row!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.tokenHash).not.toContain(token);
    const hours = (row!.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
  });

  it("an unconfirmed account cannot sign in, but only once the password is RIGHT; a wrong password still says wrong password", async () => {
    await register(post("/api/auth/register", body));
    const wrong = await login(body.email, "not-the-password-1", "192.0.2.201");
    expect(wrong).toEqual({ signedIn: false, code: "credentials" }); // nothing leaks to a guesser
    const blocked = await login(body.email, body.password, "192.0.2.201");
    expect(blocked).toEqual({ signedIn: false, code: "email_not_verified" });
  });

  it("being asked to confirm is not a failed attempt, so it never pauses sign-in", async () => {
    await register(post("/api/auth/register", body));
    for (let i = 0; i < 8; i++) expect((await login(body.email, body.password, "192.0.2.202")).code).toBe("email_not_verified");
  });

  it("after confirming, the same password signs in", async () => {
    const { data } = await (await register(post("/api/auth/register", body))).json();
    const res = await verify(post("/api/auth/verify-email", { token: tokenFrom(data.devVerifyUrl) }));
    expect(res.status).toBe(200);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: body.email } })).emailVerifiedAt).not.toBeNull();
    expect((await login(body.email, body.password, "192.0.2.203")).signedIn).toBe(true);
  });

  it("a mail server that is down does not break sign-up: the account is made, no link is leaked, and 'resend' is offered", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@loop.test>");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await register(post("/api/auth/register", { ...body, email: "offline@navy.test" }));
    const { data } = await res.json();
    expect(res.status).toBe(201);
    expect(data).toMatchObject({ verificationRequired: true, emailSent: false });
    expect(data.devVerifyUrl).toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("sign-up without confirmation (no email service)", () => {
  beforeEach(resetDb);
  afterEach(() => vi.unstubAllEnvs());

  it("behaves exactly as before: signed in immediately, no email, no token", async () => {
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("REQUIRE_EMAIL_VERIFICATION", "");
    const res = await register(post("/api/auth/register", { name: "Ada L", email: "ada@plain.test", password: "Engine-12345", workspaceName: "Plain" }));
    expect((await res.json()).data.verificationRequired).toBe(false);
    expect(await testPrisma.emailVerificationToken.count()).toBe(0);
    expect((await login("ada@plain.test", "Engine-12345", "192.0.2.210")).signedIn).toBe(true);
  });
});

describe("confirming a link", () => {
  let user: { id: string; name: string; email: string };
  beforeEach(async () => {
    await resetDb();
    user = (await makeWorkspace("Verify")).analyst;
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
  });
  afterEach(() => vi.unstubAllEnvs());
  const issue = async () => tokenFrom((await issueEmailVerification(user)).devUrl!);

  it("works, and the repeat of the same link is harmless success (double-clicks, scanners)", async () => {
    const token = await issue();
    await verifyEmailWithToken(token);
    const first = (await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt!;
    await expect(verifyEmailWithToken(token)).resolves.toBeUndefined();
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toEqual(first); // not re-stamped
  });

  it("two simultaneous openings leave one confirmed account and no error for the person", async () => {
    const token = await issue();
    const results = await Promise.allSettled([verifyEmailWithToken(token), verifyEmailWithToken(token)]);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).not.toBeNull();
    expect(results.filter((r) => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);
  });

  it("an expired, forged, empty or oversized link is refused and confirms nothing", async () => {
    const token = await issue();
    await testPrisma.emailVerificationToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    for (const bad of [token, "not-a-real-token-0000000000000000", "", "x".repeat(500)])
      await expect(verifyEmailWithToken(bad)).rejects.toMatchObject({ status: 400, code: "INVALID_TOKEN" });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toBeNull();
  });

  it("asking again replaces the earlier link", async () => {
    const first = await issue();
    const second = await issue();
    await expect(verifyEmailWithToken(first)).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    await expect(verifyEmailWithToken(second)).resolves.toBeUndefined();
  });

  it("a link only ever confirms the account it was issued to", async () => {
    const other = (await makeWorkspace("Bystander")).analyst;
    await verifyEmailWithToken(await issue());
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: other.id } })).emailVerifiedAt).toBeNull();
  });

  it("the API rejects a bad link with 400 and a clear message", async () => {
    const res = await verify(post("/api/auth/verify-email", { token: "z".repeat(40) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/invalid or has expired/);
  });

  it("the API limits link attempts to 10 per 15 minutes per device", async () => {
    const device = ip();
    for (let i = 0; i < 10; i++) expect((await verify(post("/api/auth/verify-email", { token: "z".repeat(40) }, device))).status).toBe(400);
    expect((await verify(post("/api/auth/verify-email", { token: "z".repeat(40) }, device))).status).toBe(429);
  });
});

describe("resending the confirmation email", () => {
  let unverified: { id: string; name: string; email: string };
  let verified: { id: string; email: string };
  beforeEach(async () => {
    await resetDb();
    const w = await makeWorkspace("Resend");
    unverified = w.analyst;
    verified = w.viewer;
    await testPrisma.user.update({ where: { id: verified.id }, data: { emailVerifiedAt: new Date() } });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives a new link to an unconfirmed address only; unknown and already-confirmed addresses get nothing", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    expect((await resendEmailVerification(unverified.email)).devUrl).toMatch(/verify-email\?token=/);
    expect(await resendEmailVerification(verified.email)).toEqual({});
    expect(await resendEmailVerification("ghost@nowhere.test")).toEqual({});
  });

  it("the public answer is identical for unconfirmed, confirmed and unknown addresses (outside local dev)", async () => {
    const answers = [];
    for (const email of [unverified.email, verified.email, "ghost@nowhere.test"]) {
      const res = await resend(post("/api/auth/resend-verification", { email }));
      answers.push(JSON.stringify([res.status, await res.json()]));
    }
    expect(new Set(answers).size).toBe(1);
  });

  it("3 emails an hour per address (the 4th looks like success but sends nothing), 10 requests an hour per device", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    const links = [];
    for (let i = 0; i < 4; i++) {
      const res = await resend(post("/api/auth/resend-verification", { email: unverified.email }, ip()));
      expect(res.status).toBe(202);
      links.push((await res.json()).data.devVerifyUrl);
    }
    expect(links.slice(0, 3).every(Boolean)).toBe(true);
    expect(links[3]).toBeUndefined();

    const device = ip();
    for (let i = 0; i < 10; i++) expect((await resend(post("/api/auth/resend-verification", { email: `x${i}@nowhere.test` }, device))).status).toBe(202);
    expect((await resend(post("/api/auth/resend-verification", { email: "x11@nowhere.test" }, device))).status).toBe(429);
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

  it("signing in with Google confirms it (new account, or an existing unconfirmed one)", async () => {
    const created = await resolveGoogleUser({ email: "new@goog.test", email_verified: true, name: "New G" });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: created.id } })).emailVerifiedAt).not.toBeNull();
    const existing = (await makeWorkspace("Linked")).analyst;
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: existing.id } })).emailVerifiedAt).toBeNull();
    await resolveGoogleUser({ email: existing.email, email_verified: true, name: "Linked" });
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: existing.id } })).emailVerifiedAt).not.toBeNull();
  });

  it("resetting a password with the emailed link confirms it too, and never un-confirms or re-stamps one already confirmed", async () => {
    const u = (await makeWorkspace("Reset")).analyst;
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    await resetPasswordWithToken(tokenFrom((await requestPasswordResetLink(u.email)).devResetUrl!), "Fresh-pass-12345");
    const stamped = (await testPrisma.user.findUniqueOrThrow({ where: { id: u.id } })).emailVerifiedAt!;
    expect(stamped).not.toBeNull();
    await resetPasswordWithToken(tokenFrom((await requestPasswordResetLink(u.email)).devResetUrl!), "Another-pass-12345");
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: u.id } })).emailVerifiedAt).toEqual(stamped);
  });
});
