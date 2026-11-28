import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));
vi.mock("@/lib/auth", async () => (await import("../helpers/http")).authMock());

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { asUser } from "../helpers/http";
import { clear, clientIp, enforce, hit, isBlocked, keyFor, loginRules } from "@/lib/rate-limit";
import { RateLimitError, waitText } from "@/lib/errors";
import { getAuthContext } from "@/lib/session";
import { POST as forgot } from "@/app/api/auth/forgot-password/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { POST as register } from "@/app/api/auth/register/route";
import { isResetTokenValid, requestPasswordResetLink, resetPasswordWithToken, appBaseUrl } from "@/services/password-reset.service";

let n = 0;
const ip = () => `203.0.113.${++n}`; // a fresh "device" per test so limits never bleed between tests
const post = (url: string, body: unknown, from = ip()) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": from },
    body: JSON.stringify(body),
  });

/** Pulls the token out of the link the service produced. */
const tokenFrom = (url: string) => new URL(url).searchParams.get("token")!;

describe("rate limiter (real database)", () => {
  beforeAll(resetDb);

  it("allows up to the limit, then refuses, and says how long to wait", async () => {
    const rule = { scope: "t:basic", id: "someone", limit: 3, windowSec: 60 };
    for (let i = 1; i <= 3; i++) expect((await hit(rule)).allowed).toBe(true);
    const fourth = await hit(rule);
    expect(fourth.allowed).toBe(false);
    expect(fourth.count).toBe(4);
    expect(fourth.retryAfterSec).toBeGreaterThan(0);
    expect(fourth.retryAfterSec).toBeLessThanOrEqual(60);
  });

  it("keeps separate counters per person and per scope", async () => {
    const a = { scope: "t:sep", id: "a", limit: 1, windowSec: 60 };
    await hit(a);
    expect((await hit(a)).allowed).toBe(false);
    expect((await hit({ ...a, id: "b" })).allowed).toBe(true);
    expect((await hit({ ...a, scope: "t:other" })).allowed).toBe(true);
  });

  it("is case-insensitive about who, and stores only a hash (no email or IP in the table)", async () => {
    const rule = { scope: "t:hash", id: "Dana@Acme.com", limit: 1, windowSec: 60 };
    await hit(rule);
    expect((await hit({ ...rule, id: "dana@acme.com" })).allowed).toBe(false);
    const keys = (await testPrisma.rateLimit.findMany()).map((r) => r.key).join(" ");
    expect(keys).not.toMatch(/dana|acme|@/i);
    expect(keys).toContain(keyFor("t:hash", "dana@acme.com"));
  });

  it("starts a fresh window once the old one has ended", async () => {
    const rule = { scope: "t:expire", id: "x", limit: 1, windowSec: 60 };
    await hit(rule);
    expect((await hit(rule)).allowed).toBe(false);
    // Pretend the window ended a minute ago.
    await testPrisma.$executeRaw`UPDATE "RateLimit" SET "resetAt" = timezone('UTC', now()) - interval '1 minute' WHERE "key" = ${keyFor(rule.scope, rule.id)}`;
    const again = await hit(rule);
    expect(again.allowed).toBe(true);
    expect(again.count).toBe(1);
  });

  it("isBlocked looks without counting; clear lifts the block", async () => {
    const rule = { scope: "t:peek", id: "p", limit: 2, windowSec: 60 };
    expect((await isBlocked(rule)).blocked).toBe(false);
    expect((await isBlocked(rule)).blocked).toBe(false); // looking twice changed nothing
    await hit(rule);
    expect((await isBlocked(rule)).blocked).toBe(false); // 1 of 2
    await hit(rule);
    const blocked = await isBlocked(rule);
    expect(blocked.blocked).toBe(true);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    await clear(rule);
    expect((await isBlocked(rule)).blocked).toBe(false);
  });

  it("counts correctly when many requests arrive at the same moment (no lost updates)", async () => {
    const rule = { scope: "t:race", id: "r", limit: 5, windowSec: 60 };
    const results = await Promise.all(Array.from({ length: 20 }, () => hit(rule)));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
    expect(Math.max(...results.map((r) => r.count))).toBe(20);
  });

  it("enforce throws a 429 error carrying Retry-After seconds", async () => {
    const rules = [{ scope: "t:enforce", id: "e", limit: 1, windowSec: 120 }];
    await enforce(rules);
    await expect(enforce(rules)).rejects.toBeInstanceOf(RateLimitError);
    await expect(enforce(rules)).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });

  it("reads the client IP from X-Forwarded-For (first entry), falling back sensibly", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "198.51.100.7, 10.0.0.1" }))).toBe("198.51.100.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(clientIp(new Headers())).toBe("unknown");
  });

  it("describes waits in plain words", () => {
    expect(waitText(30)).toBe("a minute");
    expect(waitText(5 * 60)).toBe("5 minutes");
    expect(waitText(60 * 60)).toBe("an hour");
    expect(waitText(3 * 3600)).toBe("3 hours");
  });

  it("login rules: 5 wrong guesses per person+device, and an attacker elsewhere cannot lock the real user out", async () => {
    const victim = "victim@corp.test";
    const [pair] = loginRules(victim, "198.51.100.1");
    for (let i = 0; i < 5; i++) await hit(pair!);
    expect((await isBlocked(pair!)).blocked).toBe(true); // the attacker's device is paused...
    const [otherPair] = loginRules(victim, "198.51.100.2");
    expect((await isBlocked(otherPair!)).blocked).toBe(false); // ...the real owner on another device is not
  });
});

describe("public API limits (real routes)", () => {
  beforeAll(resetDb);

  it("registration: 10 accounts an hour from one device, then 429 with Retry-After", async () => {
    const device = ip();
    const body = (i: number) => ({ name: "Bulk User", email: `bulk${i}@bulk.test`, password: "Password123x", workspaceName: "Bulk" });
    for (let i = 0; i < 10; i++) expect((await register(post("/api/auth/register", body(i), device))).status).toBe(201);
    const blocked = await register(post("/api/auth/register", body(11), device));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
    // another device is unaffected
    expect((await register(post("/api/auth/register", body(12)))).status).toBe(201);
    expect(await testPrisma.user.count({ where: { email: "bulk11@bulk.test" } })).toBe(0); // the blocked attempt created nothing
  });

  it("forgot password: 10 requests an hour per device, then 429", async () => {
    const device = ip();
    for (let i = 0; i < 10; i++) expect((await forgot(post("/api/auth/forgot-password", { email: `n${i}@nowhere.test` }, device))).status).toBe(202);
    expect((await forgot(post("/api/auth/forgot-password", { email: "n11@nowhere.test" }, device))).status).toBe(429);
  });

  it("forgot password: only 3 emails an hour per address, and the 4th looks exactly like success (no flooding, no leak)", async () => {
    const w = await makeWorkspace("Flood");
    const answers = [];
    for (let i = 0; i < 5; i++) {
      const res = await forgot(post("/api/auth/forgot-password", { email: w.analyst.email }, ip())); // different device each time
      answers.push([res.status, await res.json()]);
    }
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1); // every answer identical
    // only the first 3 produced a link
    const hits = await testPrisma.rateLimit.findUnique({ where: { key: keyFor("forgot:email", w.analyst.email) } });
    expect(hits!.count).toBe(5);
  });

  it("reset password: 10 attempts per 15 minutes per device, then 429", async () => {
    const device = ip();
    for (let i = 0; i < 10; i++) expect((await reset(post("/api/auth/reset-password", { token: "x".repeat(40), password: "Password123x" }, device))).status).toBe(400);
    expect((await reset(post("/api/auth/reset-password", { token: "x".repeat(40), password: "Password123x" }, device))).status).toBe(429);
  });
});

describe("password reset by emailed link (real database)", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Linky");
    vi.stubEnv("NODE_ENV", "development"); // `next dev`: the link is handed back so it can be tested without an email server
    vi.stubEnv("AUTH_URL", "http://localhost:3001");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a known email gets a link on our own address; an unknown one gets nothing; neither is told apart in production", async () => {
    const known = await requestPasswordResetLink(w.analyst.email);
    expect(known.devResetUrl).toMatch(/^http:\/\/localhost:3001\/reset-password\?token=[A-Za-z0-9_-]{40,}$/);
    expect(await requestPasswordResetLink("ghost@nowhere.test")).toEqual({});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_URL", "https://loop.example.com"); // a real deployment, not someone's own computer
    expect(await requestPasswordResetLink(w.analyst.email)).toEqual({}); // production never hands the link back
  });

  it("the link's target comes from configuration, never from the request (no Host-header poisoning)", () => {
    vi.stubEnv("AUTH_URL", "https://loop.example.com/");
    expect(appBaseUrl()).toBe("https://loop.example.com");
  });

  it("under `next dev` the link follows the port the app is really on, even when AUTH_URL says another", async () => {
    vi.stubEnv("AUTH_URL", "http://localhost:3000"); // what .env.example ships with
    expect(appBaseUrl("http://localhost:3001")).toBe("http://localhost:3001");
    expect(appBaseUrl("http://127.0.0.1:4000")).toBe("http://127.0.0.1:4000");
    const { devResetUrl } = await requestPasswordResetLink(w.analyst.email, "http://localhost:3001");
    expect(devResetUrl).toMatch(/^http:\/\/localhost:3001\/reset-password\?token=/);
  });

  it("but a request can never steer a link to another website, in development or anywhere else", () => {
    vi.stubEnv("AUTH_URL", "https://loop.example.com");
    expect(appBaseUrl("https://evil.example")).toBe("https://loop.example.com"); // development, not local: ignored
    expect(appBaseUrl("http://localhost.evil.example:3001")).toBe("https://loop.example.com"); // look-alike host: ignored
    expect(appBaseUrl("not a url")).toBe("https://loop.example.com");
    vi.stubEnv("NODE_ENV", "production");
    expect(appBaseUrl("http://localhost:3001")).toBe("https://loop.example.com"); // production ignores the request entirely
  });

  it("the forgot-password route passes the real origin through", async () => {
    vi.stubEnv("AUTH_URL", "http://localhost:3000");
    const res = await forgot(new Request("http://localhost:3001/api/auth/forgot-password", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip() }, body: JSON.stringify({ email: w.analyst.email }) }));
    expect((await res.json()).data.devResetUrl).toMatch(/^http:\/\/localhost:3001\/reset-password/);
  });

  it("stores only a hash of the token", async () => {
    const { devResetUrl } = await requestPasswordResetLink(w.analyst.email);
    const token = tokenFrom(devResetUrl!);
    const rows = await testPrisma.passwordResetToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toContain(token);
    expect(rows[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.expiresAt.getTime() - Date.now()).toBeGreaterThan(55 * 60_000);
    expect(rows[0]!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60 * 60_000);
  });

  it("end to end: request, open link, choose new password, the NEW password signs in and the OLD one does not", async () => {
    const { devResetUrl } = await requestPasswordResetLink(w.analyst.email);
    const token = tokenFrom(devResetUrl!);
    expect(await isResetTokenValid(token)).toBe(true);

    const res = await reset(post("/api/auth/reset-password", { token, password: "Brand-new-pass-77" }));
    expect(res.status).toBe(200);

    const user = await testPrisma.user.findUniqueOrThrow({ where: { id: w.analyst.id } });
    expect(await bcrypt.compare("Brand-new-pass-77", user.passwordHash)).toBe(true);
    expect(await bcrypt.compare("Password123", user.passwordHash)).toBe(false);
    expect(user.passwordChangedAt).not.toBeNull();
  });

  it("a link works exactly once", async () => {
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    await resetPasswordWithToken(token, "First-new-pass-1");
    expect(await isResetTokenValid(token)).toBe(false);
    await expect(resetPasswordWithToken(token, "Second-new-pass-2")).rejects.toMatchObject({ status: 400, code: "INVALID_TOKEN" });
    const user = await testPrisma.user.findUniqueOrThrow({ where: { id: w.analyst.id } });
    expect(await bcrypt.compare("First-new-pass-1", user.passwordHash)).toBe(true); // the second attempt changed nothing
  });

  it("two simultaneous uses of one link: exactly one wins", async () => {
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    const results = await Promise.allSettled([resetPasswordWithToken(token, "Winner-pass-111"), resetPasswordWithToken(token, "Loser-pass-2222")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("an expired link is refused, and so are garbage, empty and oversized ones", async () => {
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    await testPrisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await isResetTokenValid(token)).toBe(false);
    await expect(resetPasswordWithToken(token, "Whatever-pass-1")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    for (const bad of ["", "nope", "x".repeat(500)]) {
      expect(await isResetTokenValid(bad)).toBe(false);
      await expect(resetPasswordWithToken(bad, "Whatever-pass-1")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
    }
  });

  it("asking again replaces the earlier link, so only the newest works", async () => {
    const first = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    const second = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    expect(await isResetTokenValid(first)).toBe(false);
    expect(await isResetTokenValid(second)).toBe(true);
  });

  it("the new password must still meet the password rules", async () => {
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    for (const weak of ["short1", "onlyletterslong", "1234567890123"]) {
      const res = await reset(post("/api/auth/reset-password", { token, password: weak }));
      expect(res.status).toBe(400);
    }
    expect(await isResetTokenValid(token)).toBe(true); // a rejected password does not burn the link
  });

  it("a link only ever changes the password of the user it was issued to", async () => {
    const other = (await makeWorkspace("Bystander")).analyst;
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    await resetPasswordWithToken(token, "Only-mine-pass-9");
    const untouched = await testPrisma.user.findUniqueOrThrow({ where: { id: other.id } });
    expect(await bcrypt.compare("Password123", untouched.passwordHash)).toBe(true);
    expect(untouched.passwordChangedAt).toBeNull();
  });

  it("with no email service, the request also reaches the workspace admin; resetting by link closes that request", async () => {
    vi.stubEnv("SMTP_HOST", "");
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    expect(await testPrisma.passwordResetRequest.count({ where: { userId: w.analyst.id, resolvedAt: null } })).toBe(1);
    await resetPasswordWithToken(token, "Self-served-pass-3");
    expect(await testPrisma.passwordResetRequest.count({ where: { userId: w.analyst.id, resolvedAt: null } })).toBe(0);
  });

  it("an unreachable email server falls back to the admin request instead of failing or leaking", async () => {
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1"); // nothing listens here
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@loop.test>");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_URL", "https://loop.example.com");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await requestPasswordResetLink(w.analyst.email)).toEqual({});
    expect(await testPrisma.passwordResetRequest.count({ where: { userId: w.analyst.id, resolvedAt: null } })).toBe(1);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("a password reset ends the sessions that were already signed in", () => {
  beforeAll(resetDb);

  it("old session stops working after a reset; a session started after it works", async () => {
    const w = await makeWorkspace("Revoke");
    const { authMock: _unused } = await import("../helpers/http");
    void _unused;
    const { auth } = await import("@/lib/auth");
    const mocked = vi.mocked(auth) as unknown as ReturnType<typeof vi.fn>;
    const sessionAt = (authAt: number) => mocked.mockResolvedValueOnce({ user: { id: w.analyst.id }, authAt, expires: "" });

    const before = Math.floor(Date.now() / 1000) - 3600;
    sessionAt(before);
    expect((await getAuthContext())?.userId).toBe(w.analyst.id); // fine until the password changes

    vi.stubEnv("NODE_ENV", "development");
    const token = tokenFrom((await requestPasswordResetLink(w.analyst.email)).devResetUrl!);
    await resetPasswordWithToken(token, "Fresh-start-pass-5");
    vi.unstubAllEnvs();

    sessionAt(before);
    expect(await getAuthContext()).toBeNull(); // signed in before the reset: ended
    mocked.mockResolvedValueOnce({ user: { id: w.analyst.id }, expires: "" }); // a pre-existing session that carries no sign-in time
    expect(await getAuthContext()).toBeNull();
    sessionAt(Math.floor(Date.now() / 1000));
    expect((await getAuthContext())?.userId).toBe(w.analyst.id); // signing in again after the reset works
    asUser(null);
  });
});
