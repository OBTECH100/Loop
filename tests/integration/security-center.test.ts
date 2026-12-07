import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));
vi.mock("@/lib/auth", async () => (await import("../helpers/http")).authMock());

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { asUser } from "../helpers/http";
import { auth } from "@/lib/auth";
import { getAuthContext, type AuthContext } from "@/lib/session";
import { recordAudit } from "@/lib/audit";
import { base32Decode, totpAt } from "@/lib/totp";
import { decryptSecret } from "@/lib/secret-crypto";
import { MAX_SESSIONS, createSession, endAllSessions, listSessions, revokeOtherSessions, revokeSession, TOUCH_EVERY_MS } from "@/services/session.service";
import { beginTwoFactorSetup, confirmTwoFactor, disableTwoFactor, regenerateRecoveryCodes, twoFactorStatus, verifySecondFactor } from "@/services/two-factor.service";
import { listMyActivity, listWorkspaceAudit } from "@/services/audit.service";
import { addMember, changeMemberRole, registerWorkspaceOwner, removeMember } from "@/services/workspace.service";
import { changeOwnPassword, resolveResetRequest, requestPasswordReset } from "@/services/password.service";
import { requestPasswordResetLink, resetPasswordWithToken } from "@/services/password-reset.service";
import { POST as revokeOthersRoute } from "@/app/api/security/sessions/revoke-others/route";
import { DELETE as revokeOneRoute } from "@/app/api/security/sessions/[id]/route";
import { POST as setupRoute } from "@/app/api/security/2fa/setup/route";
import { POST as enableRoute } from "@/app/api/security/2fa/enable/route";
import { POST as registerRoute } from "@/app/api/auth/register/route";

type U = { id: string; email: string; name: string; role: Role; workspaceId: string };
const ctxOf = (u: U, sessionId: string | null = null): AuthContext => ({ userId: u.id, workspaceId: u.workspaceId, role: u.role, name: u.name, email: u.email, sessionId });
const meta = (ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36", ip = "203.0.113.9") => ({ ip, userAgent: ua });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Turns two-factor on for a user and returns what a phone would hold. */
async function enableTwoFactor(u: U) {
  const ctx = ctxOf(u);
  const setup = await beginTwoFactorSetup(ctx);
  const secret = base32Decode(setup.secret);
  const { recoveryCodes } = await confirmTwoFactor(ctx, totpAt(secret));
  return { ctx, secret, base32: setup.secret, recoveryCodes };
}
/** A code that is valid right now AND newer than the last one used (the test cannot wait 30 seconds between codes). */
async function freshCode(u: U, secret: Buffer) {
  await testPrisma.user.update({ where: { id: u.id }, data: { totpLastStep: null } });
  return totpAt(secret);
}
const row = (id: string) => testPrisma.user.findUniqueOrThrow({ where: { id } });

describe("device sessions", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Devices");
  });

  it("records where a device signed in from and shows it in plain words, marking the current one", async () => {
    const a = await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1", "198.51.100.4"));
    const list = await listSessions(ctxOf(w.analyst, a));
    expect(list).toHaveLength(2);
    expect(list.find((s) => s.current)).toMatchObject({ id: a, device: "Chrome on Windows", ip: "203.0.113.9" });
    expect(list.find((s) => !s.current)).toMatchObject({ device: "Safari on iOS", ip: "198.51.100.4" });
  });

  it("lists only the caller's own devices", async () => {
    await createSession(w.analyst.id, meta());
    await createSession(w.viewer.id, meta());
    expect(await listSessions(ctxOf(w.analyst))).toHaveLength(1);
  });

  it("signs out another device of your own, and records it", async () => {
    const mine = await createSession(w.analyst.id, meta());
    const other = await createSession(w.analyst.id, meta());
    await revokeSession(ctxOf(w.analyst, mine), other);
    expect(await testPrisma.userSession.count({ where: { id: other } })).toBe(0);
    expect(await testPrisma.userSession.count({ where: { id: mine } })).toBe(1);
    expect((await listMyActivity(ctxOf(w.analyst))).map((e) => e.type)).toContain("SESSION_REVOKED");
  });

  it("will not sign out someone else's device: it looks exactly like a device that does not exist", async () => {
    const theirs = await createSession(w.viewer.id, meta());
    await expect(revokeSession(ctxOf(w.analyst), theirs)).rejects.toMatchObject({ status: 404 });
    expect(await testPrisma.userSession.count({ where: { id: theirs } })).toBe(1);
  });

  it("will not sign out the device you are using (that is what Sign out is for)", async () => {
    const mine = await createSession(w.analyst.id, meta());
    await expect(revokeSession(ctxOf(w.analyst, mine), mine)).rejects.toMatchObject({ status: 400, code: "CURRENT_SESSION" });
  });

  it("'sign out all other devices' keeps this one and nobody else's are touched", async () => {
    const mine = await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta());
    const bystander = await createSession(w.viewer.id, meta());
    expect(await revokeOtherSessions(ctxOf(w.analyst, mine))).toBe(2);
    expect((await listSessions(ctxOf(w.analyst, mine))).map((s) => s.id)).toEqual([mine]);
    expect(await testPrisma.userSession.count({ where: { id: bystander } })).toBe(1);
  });

  it(`keeps at most ${MAX_SESSIONS} devices per person, quietly dropping the least recently used`, async () => {
    const ids: string[] = [];
    for (let i = 0; i < MAX_SESSIONS + 2; i++) {
      ids.push(await createSession(w.analyst.id, meta()));
      await testPrisma.userSession.update({ where: { id: ids[i]! }, data: { lastSeenAt: new Date(Date.now() - (MAX_SESSIONS + 2 - i) * 1000) } });
    }
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBeLessThanOrEqual(MAX_SESSIONS + 1);
    await createSession(w.analyst.id, meta());
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(MAX_SESSIONS);
    expect(await testPrisma.userSession.count({ where: { id: ids[0] } })).toBe(0); // the oldest went
  });
});

describe("a signed-out device stops working (getAuthContext)", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  const as = (userId: string, extra: Record<string, unknown> = {}) => vi.mocked(auth).mockResolvedValueOnce({ user: { id: userId }, authAt: Math.floor(Date.now() / 1000), expires: "", ...extra } as never);
  beforeEach(async () => {
    await resetDb();
    asUser(null);
    w = await makeWorkspace("Revoked");
  });

  it("a live device is accepted and reports its id", async () => {
    const sid = await createSession(w.analyst.id, meta());
    as(w.analyst.id, { sid });
    expect((await getAuthContext())?.sessionId).toBe(sid);
  });

  it("the moment the device is signed out, its cookie is refused", async () => {
    const sid = await createSession(w.analyst.id, meta());
    await revokeSession(ctxOf(w.analyst, await createSession(w.analyst.id, meta())), sid);
    as(w.analyst.id, { sid });
    expect(await getAuthContext()).toBeNull();
  });

  it("a cookie naming another person's device is refused", async () => {
    const theirs = await createSession(w.viewer.id, meta());
    as(w.analyst.id, { sid: theirs });
    expect(await getAuthContext()).toBeNull();
  });

  it("a made-up device id is refused", async () => {
    as(w.analyst.id, { sid: "does-not-exist" });
    expect(await getAuthContext()).toBeNull();
  });

  it("a session from before devices were tracked (no id) keeps working until it expires", async () => {
    as(w.analyst.id);
    expect((await getAuthContext())?.userId).toBe(w.analyst.id);
  });

  it("refreshes 'last active' at most every few minutes, so the list stays accurate without a write per click", async () => {
    const sid = await createSession(w.analyst.id, meta());
    const stale = new Date(Date.now() - TOUCH_EVERY_MS - 60_000);
    await testPrisma.userSession.update({ where: { id: sid }, data: { lastSeenAt: stale } });
    as(w.analyst.id, { sid });
    await getAuthContext();
    await sleep(150);
    expect((await testPrisma.userSession.findUniqueOrThrow({ where: { id: sid } })).lastSeenAt.getTime()).toBeGreaterThan(stale.getTime() + TOUCH_EVERY_MS);
    const recent = (await testPrisma.userSession.findUniqueOrThrow({ where: { id: sid } })).lastSeenAt;
    as(w.analyst.id, { sid });
    await getAuthContext();
    await sleep(100);
    expect((await testPrisma.userSession.findUniqueOrThrow({ where: { id: sid } })).lastSeenAt).toEqual(recent); // not touched again
  });

  it("removing a member ends their devices", async () => {
    const sid = await createSession(w.analyst.id, meta());
    await removeMember(ctxOf(w.admin), w.analyst.id);
    expect(await testPrisma.userSession.count({ where: { id: sid } })).toBe(0);
  });
});

describe("password changes end sessions", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Passwords");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("changing your own password signs out your OTHER devices but not this one", async () => {
    const mine = await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta());
    await changeOwnPassword(ctxOf(w.analyst, mine), { currentPassword: "Password123", newPassword: "A-brand-new-passphrase-31" });
    expect((await listSessions(ctxOf(w.analyst, mine))).map((s) => s.id)).toEqual([mine]);
    expect((await listMyActivity(ctxOf(w.analyst))).map((e) => e.type)).toContain("PASSWORD_CHANGED");
  });

  it("a password reset by emailed link ends every device", async () => {
    await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta());
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    const url = (await requestPasswordResetLink(w.analyst.email)).devResetUrl!;
    await resetPasswordWithToken(new URL(url).searchParams.get("token")!, "Reset-to-this-passphrase-5");
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(0);
    const types = (await listMyActivity(ctxOf(w.analyst))).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(["PASSWORD_RESET_REQUESTED", "PASSWORD_RESET_COMPLETED"]));
  });

  it("a temporary password set by an admin ends every device of that person, and the admin's action is on the record", async () => {
    await createSession(w.analyst.id, meta());
    await requestPasswordReset(w.analyst.email);
    const request = await testPrisma.passwordResetRequest.findFirstOrThrow({ where: { userId: w.analyst.id } });
    await resolveResetRequest(ctxOf(w.admin), request.id);
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(0);
    const log = await listWorkspaceAudit(ctxOf(w.admin));
    expect(log.find((e) => e.type === "PASSWORD_SET_BY_ADMIN")).toMatchObject({ who: w.admin.email, detail: `member: ${w.analyst.email}` });
  });

  it("endAllSessions only affects the person named", async () => {
    await createSession(w.analyst.id, meta());
    await createSession(w.viewer.id, meta());
    await endAllSessions(w.analyst.id);
    expect(await testPrisma.userSession.count({ where: { userId: w.viewer.id } })).toBe(1);
  });
});

describe("two-factor authentication", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("TwoFactor");
  });

  it("setup makes a secret and a QR code, stores the secret ENCRYPTED, and enforces nothing until a code is confirmed", async () => {
    const setup = await beginTwoFactorSetup(ctxOf(w.analyst));
    expect(setup.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(setup.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setup.otpauthUrl).toContain(`secret=${setup.secret}`);
    const stored = await row(w.analyst.id);
    expect(stored.totpSecretEnc).toBeTruthy();
    expect(stored.totpSecretEnc).not.toContain(setup.secret);
    expect(decryptSecret(stored.totpSecretEnc!)).toBe(setup.secret);
    expect(stored.totpEnabledAt).toBeNull();
    expect((await twoFactorStatus(w.analyst.id)).enabled).toBe(false);
  });

  it("a wrong code does not turn it on and says so on the code field", async () => {
    const setup = await beginTwoFactorSetup(ctxOf(w.analyst));
    const right = totpAt(base32Decode(setup.secret));
    const wrong = right === "000000" ? "111111" : "000000";
    await expect(confirmTwoFactor(ctxOf(w.analyst), wrong)).rejects.toMatchObject({ status: 400, code: "INVALID_CODE", details: { code: [expect.any(String)] } });
    expect((await row(w.analyst.id)).totpEnabledAt).toBeNull();
  });

  it("confirming with a real code turns it on and issues 10 one-time recovery codes, stored only as hashes", async () => {
    const { recoveryCodes } = await enableTwoFactor(w.analyst);
    expect(recoveryCodes).toHaveLength(10);
    expect(new Set(recoveryCodes).size).toBe(10);
    for (const c of recoveryCodes) expect(c).toMatch(/^[a-hj-km-np-z2-9]{5}-[a-hj-km-np-z2-9]{5}$/);
    const stored = await testPrisma.recoveryCode.findMany({ where: { userId: w.analyst.id } });
    expect(stored).toHaveLength(10);
    for (const s of stored) {
      expect(s.codeHash).toMatch(/^[0-9a-f]{64}$/);
      for (const c of recoveryCodes) expect(s.codeHash).not.toContain(c.replace("-", ""));
    }
    expect(await twoFactorStatus(w.analyst.id)).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });
    expect((await listMyActivity(ctxOf(w.analyst))).map((e) => e.type)).toContain("TWO_FACTOR_ENABLED");
  });

  it("cannot be confirmed without starting, or started twice once on", async () => {
    await expect(confirmTwoFactor(ctxOf(w.analyst), "123456")).rejects.toMatchObject({ code: "NOT_STARTED" });
    await enableTwoFactor(w.analyst);
    await expect(beginTwoFactorSetup(ctxOf(w.analyst))).rejects.toMatchObject({ status: 409, code: "ALREADY_ENABLED" });
    await expect(confirmTwoFactor(ctxOf(w.analyst), "123456")).rejects.toMatchObject({ status: 409 });
  });

  it("an authenticator code works once: the same code cannot be replayed", async () => {
    const { secret } = await enableTwoFactor(w.analyst);
    const code = await freshCode(w.analyst, secret);
    expect(await verifySecondFactor(await row(w.analyst.id), code)).toEqual({ ok: true, method: "totp" });
    expect((await verifySecondFactor(await row(w.analyst.id), code)).ok).toBe(false);
  });

  it("two requests racing with the same valid code: exactly one wins", async () => {
    const { secret } = await enableTwoFactor(w.analyst);
    const code = await freshCode(w.analyst, secret);
    const user = await row(w.analyst.id);
    const results = await Promise.all([verifySecondFactor(user, code), verifySecondFactor(user, code), verifySecondFactor(user, code)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("a recovery code works once, in any case or spacing, and a wrong one never does", async () => {
    const { recoveryCodes } = await enableTwoFactor(w.analyst);
    const user = await row(w.analyst.id);
    expect(await verifySecondFactor(user, recoveryCodes[0]!.toUpperCase())).toEqual({ ok: true, method: "recovery" });
    expect((await verifySecondFactor(user, recoveryCodes[0]!)).ok).toBe(false);
    expect(await verifySecondFactor(user, recoveryCodes[1]!.replace("-", " "))).toEqual({ ok: true, method: "recovery" });
    expect((await verifySecondFactor(user, "aaaaa-bbbbb")).ok).toBe(false);
    expect((await twoFactorStatus(w.analyst.id)).recoveryCodesLeft).toBe(8);
  });

  it("someone else's authenticator or recovery codes never work for you", async () => {
    const a = await enableTwoFactor(w.analyst);
    const b = await enableTwoFactor(w.viewer);
    expect((await verifySecondFactor(await row(w.viewer.id), await freshCode(w.analyst, a.secret))).ok).toBe(false);
    expect((await verifySecondFactor(await row(w.viewer.id), a.recoveryCodes[0]!)).ok).toBe(false);
    expect((await verifySecondFactor(await row(w.analyst.id), b.recoveryCodes[0]!)).ok).toBe(false);
  });

  it("nothing is accepted for an account that has it off", async () => {
    expect((await verifySecondFactor(await row(w.analyst.id), "123456")).ok).toBe(false);
  });

  it("turning it off needs the password AND a code, then removes the secret and every recovery code", async () => {
    const { secret } = await enableTwoFactor(w.analyst);
    const ctx = ctxOf(w.analyst);
    await expect(disableTwoFactor(ctx, { password: "wrong-password", code: await freshCode(w.analyst, secret) })).rejects.toMatchObject({ code: "WRONG_PASSWORD", details: { password: [expect.any(String)] } });
    await expect(disableTwoFactor(ctx, { password: "Password123", code: "000000" })).rejects.toMatchObject({ code: "INVALID_CODE" });
    expect((await row(w.analyst.id)).totpEnabledAt).not.toBeNull(); // both failures changed nothing
    await disableTwoFactor(ctx, { password: "Password123", code: await freshCode(w.analyst, secret) });
    expect(await row(w.analyst.id)).toMatchObject({ totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null });
    expect(await testPrisma.recoveryCode.count({ where: { userId: w.analyst.id } })).toBe(0);
    expect((await listMyActivity(ctx)).map((e) => e.type)).toContain("TWO_FACTOR_DISABLED");
  });

  it("a recovery code can also confirm turning it off", async () => {
    const { recoveryCodes } = await enableTwoFactor(w.analyst);
    await expect(disableTwoFactor(ctxOf(w.analyst), { password: "Password123", code: recoveryCodes[3]! })).resolves.toBeUndefined();
  });

  it("new recovery codes cancel the old ones", async () => {
    const { secret, recoveryCodes } = await enableTwoFactor(w.analyst);
    const fresh = await regenerateRecoveryCodes(ctxOf(w.analyst), { password: "Password123", code: await freshCode(w.analyst, secret) });
    expect(fresh.recoveryCodes).toHaveLength(10);
    expect((await verifySecondFactor(await row(w.analyst.id), recoveryCodes[0]!)).ok).toBe(false);
    expect(await verifySecondFactor(await row(w.analyst.id), fresh.recoveryCodes[0]!)).toMatchObject({ ok: true });
  });

  it("removing a member deletes their secret and codes with them", async () => {
    await enableTwoFactor(w.analyst);
    await removeMember(ctxOf(w.admin), w.analyst.id);
    expect(await testPrisma.recoveryCode.count({ where: { userId: w.analyst.id } })).toBe(0);
  });
});

describe("the security trail (audit log)", () => {
  let a: Awaited<ReturnType<typeof makeWorkspace>>;
  let b: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    a = await makeWorkspace("Alpha");
    b = await makeWorkspace("Bravo");
  });

  it("team changes are recorded with who did them and the details", async () => {
    const admin = ctxOf(a.admin);
    const member = await addMember(admin, { name: "New Person", email: "new@alpha.test", role: Role.VIEWER, password: "Temp-passphrase-9999" });
    await changeMemberRole(admin, member.id, Role.ANALYST);
    await removeMember(admin, member.id);
    const log = await listWorkspaceAudit(admin);
    expect(log.map((e) => e.type)).toEqual(expect.arrayContaining(["MEMBER_ADDED", "MEMBER_ROLE_CHANGED", "MEMBER_REMOVED"]));
    const changed = log.find((e) => e.type === "MEMBER_ROLE_CHANGED")!;
    expect(changed).toMatchObject({ who: a.admin.email, label: "Member role changed" });
    expect(changed.detail).toContain("new@alpha.test");
    expect(changed.detail).toContain("VIEWER");
    expect(changed.detail).toContain("ANALYST");
  });

  it("sign-up records the account being created", async () => {
    const res = await registerRoute(new Request("http://localhost/api/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.50" }, body: JSON.stringify({ name: "Fresh Owner", email: "owner@fresh.test", password: "A-strong-passphrase-12", workspaceName: "Fresh" }) }));
    expect(res.status).toBe(201);
    const owner = await testPrisma.user.findUniqueOrThrow({ where: { email: "owner@fresh.test" } });
    expect((await listMyActivity(ctxOf(owner))).map((e) => e.type)).toContain("ACCOUNT_CREATED");
  });

  it("an admin sees only their OWN workspace's trail, never another's", async () => {
    await recordAudit({ workspaceId: a.ws.id, userId: a.admin.id, actorEmail: a.admin.email, type: "SIGN_IN", meta: { method: "credentials" } });
    await recordAudit({ workspaceId: b.ws.id, userId: b.admin.id, actorEmail: b.admin.email, type: "SIGN_IN", meta: { method: "credentials" } });
    const seenByA = await listWorkspaceAudit(ctxOf(a.admin));
    expect(seenByA.map((e) => e.who)).toEqual([a.admin.email]);
    expect(seenByA.every((e) => e.who !== b.admin.email)).toBe(true);
  });

  it("only admins can read the workspace trail", async () => {
    await expect(listWorkspaceAudit(ctxOf(a.analyst))).rejects.toMatchObject({ status: 403 });
    await expect(listWorkspaceAudit(ctxOf(a.viewer))).rejects.toMatchObject({ status: 403 });
  });

  it("anyone sees their own activity, and only their own", async () => {
    await recordAudit({ workspaceId: a.ws.id, userId: a.analyst.id, actorEmail: a.analyst.email, type: "PASSWORD_CHANGED" });
    await recordAudit({ workspaceId: a.ws.id, userId: a.viewer.id, actorEmail: a.viewer.email, type: "SIGN_IN" });
    const mine = await listMyActivity(ctxOf(a.analyst));
    expect(mine.map((e) => e.type)).toEqual(["PASSWORD_CHANGED"]);
  });

  it("the actor's email is kept after the person is removed, so the trail still reads correctly", async () => {
    await recordAudit({ workspaceId: a.ws.id, userId: a.analyst.id, actorEmail: a.analyst.email, type: "SIGN_IN" });
    await removeMember(ctxOf(a.admin), a.analyst.id);
    const entry = (await listWorkspaceAudit(ctxOf(a.admin))).find((e) => e.type === "SIGN_IN");
    expect(entry?.who).toBe(a.analyst.email);
  });

  it("records the request's address and device, newest first, and caps the list", async () => {
    await recordAudit({ workspaceId: a.ws.id, userId: a.admin.id, actorEmail: a.admin.email, type: "SIGN_IN", request: meta() });
    await sleep(5);
    await recordAudit({ workspaceId: a.ws.id, userId: a.admin.id, actorEmail: a.admin.email, type: "PASSWORD_CHANGED", request: meta(undefined, "198.51.100.8") });
    const log = await listWorkspaceAudit(ctxOf(a.admin));
    expect(log[0]).toMatchObject({ type: "PASSWORD_CHANGED", ip: "198.51.100.8", device: "Chrome on Windows" });
    expect(await listWorkspaceAudit(ctxOf(a.admin), { limit: 1 })).toHaveLength(1);
  });

  it("never lets a logging problem break the action being logged", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordAudit({ workspaceId: "no-such-workspace", type: "SIGN_IN" })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("never stores a password, code or token in the details of the events the app writes", async () => {
    const admin = ctxOf(a.admin);
    await addMember(admin, { name: "Quiet", email: "quiet@alpha.test", role: Role.VIEWER, password: "Never-store-this-pass-77" });
    const dump = JSON.stringify(await testPrisma.auditEvent.findMany());
    expect(dump).not.toContain("Never-store-this-pass-77");
    expect(dump.toLowerCase()).not.toMatch(/passwordhash|\$2[aby]\$/);
  });
});

describe("the security routes", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  const req = (method: string, headers: Record<string, string> = {}, body?: unknown) =>
    new Request("http://localhost/api/security/x", { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Routes");
  });
  afterEach(() => asUser(null));

  it("require a signed-in person", async () => {
    asUser(null);
    expect((await revokeOthersRoute(req("POST"))).status).toBe(401);
    expect((await setupRoute(req("POST"))).status).toBe(401);
  });

  it("every role can use them for their OWN account (a viewer can turn on two-factor)", async () => {
    asUser(w.viewer.id);
    const res = await setupRoute(req("POST"));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.qrDataUrl).toMatch(/^data:image\/png/);
    const ok = await enableRoute(req("POST", {}, { code: totpAt(base32Decode(data.secret)) }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.recoveryCodes).toHaveLength(10);
  });

  it("refuse a request that a DIFFERENT website made on the person's behalf, and change nothing", async () => {
    const mine = await createSession(w.analyst.id, meta());
    await createSession(w.analyst.id, meta());
    asUser(w.analyst.id);
    const res = await revokeOthersRoute(req("POST", { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("CROSS_SITE");
    expect(await testPrisma.userSession.count({ where: { userId: w.analyst.id } })).toBe(2);
    expect(mine).toBeTruthy();
    const deleted = await revokeOneRoute(req("DELETE", { origin: "https://evil.example" }), { params: { id: mine } });
    expect(deleted.status).toBe(403);
  });

  it("do accept the same request from this site", async () => {
    await createSession(w.analyst.id, meta());
    asUser(w.analyst.id);
    expect((await revokeOthersRoute(req("POST", { origin: "http://localhost" }))).status).toBe(200);
  });

  it("deleting a device that is not yours is a 404, not a leak", async () => {
    const theirs = await createSession(w.viewer.id, meta());
    asUser(w.analyst.id);
    expect((await revokeOneRoute(req("DELETE"), { params: { id: theirs } })).status).toBe(404);
    expect(await testPrisma.userSession.count({ where: { id: theirs } })).toBe(1);
  });

  it("the registration route also refuses a cross-site request", async () => {
    const res = await registerRoute(new Request("http://localhost/api/auth/register", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", "x-forwarded-for": "203.0.113.77" }, body: JSON.stringify({ name: "X Y", email: "x@y.test", password: "A-strong-passphrase-12", workspaceName: "Evil" }) }));
    expect(res.status).toBe(403);
    expect(await testPrisma.user.count({ where: { email: "x@y.test" } })).toBe(0);
  });
});

describe("breached passwords are refused where passwords are chosen", () => {
  let w: Awaited<ReturnType<typeof makeWorkspace>>;
  beforeEach(async () => {
    await resetDb();
    w = await makeWorkspace("Breach");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sign-up: a common password is refused with a field error, and no account is created", async () => {
    const res = await registerRoute(new Request("http://localhost/api/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.60" }, body: JSON.stringify({ name: "Weak Person", email: "weak@breach.test", password: "Welcome1234", workspaceName: "Weak" }) }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("PASSWORD_BREACHED");
    expect(body.error.details.password[0]).toMatch(/data breach/);
    expect(await testPrisma.user.count({ where: { email: "weak@breach.test" } })).toBe(0);
  });

  it("sign-up: a password found in the online breach list is refused", async () => {
    vi.stubEnv("BREACH_CHECK", "true");
    vi.stubGlobal("fetch", async () => new Response("")); // answered below by matching suffix
    const { createHash } = await import("node:crypto");
    const pw = "Listed-in-a-breach-0042";
    const suffix = createHash("sha1").update(pw).digest("hex").toUpperCase().slice(5);
    vi.stubGlobal("fetch", async () => new Response(`${suffix}:12345`));
    const res = await registerRoute(new Request("http://localhost/api/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.61" }, body: JSON.stringify({ name: "Leaked Person", email: "leaked@breach.test", password: pw, workspaceName: "Leaked" }) }));
    expect(res.status).toBe(400);
  });

  it("changing your password: refused on the new-password field, and the old password still works", async () => {
    await expect(changeOwnPassword(ctxOf(w.analyst), { currentPassword: "Password123", newPassword: "Password12345" })).rejects.toMatchObject({ code: "PASSWORD_BREACHED", details: { newPassword: [expect.any(String)] } });
    expect(await bcrypt.compare("Password123", (await row(w.analyst.id)).passwordHash)).toBe(true);
  });

  it("resetting by link: refused, and the link is NOT used up so another password can be chosen", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SMTP_HOST", "");
    const token = new URL((await requestPasswordResetLink(w.analyst.email)).devResetUrl!).searchParams.get("token")!;
    await expect(resetPasswordWithToken(token, "Welcome12345")).rejects.toMatchObject({ code: "PASSWORD_BREACHED", details: { password: [expect.any(String)] } });
    await expect(resetPasswordWithToken(token, "Chosen-after-a-refusal-8")).resolves.toBeUndefined();
  });
});
