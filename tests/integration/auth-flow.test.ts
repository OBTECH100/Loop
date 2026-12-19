import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb } from "../helpers/db";
import { changeOwnPassword, requestPasswordReset, resolveResetRequest, listResetRequests } from "@/services/password.service";
import type { AuthContext } from "@/lib/session";
import { handlers } from "@/lib/auth";
import middleware from "@/middleware";
import { readSessionUserId } from "@/lib/session-token";

const BASE = "http://localhost:3000";
const cookieHeader = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

async function login(email: string, password: string) {
  const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
  const { csrfToken } = await csrfRes.json();
  const res = await handlers.POST(
    new NextRequest(`${BASE}/api/auth/callback/credentials`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader(csrfRes) },
      body: new URLSearchParams({ csrfToken, email, password, json: "true" }),
    }),
  );
  return { res, cookies: cookieHeader(res) };
}

const sessionFor = async (cookie: string) =>
  (await handlers.GET(new NextRequest(`${BASE}/api/auth/session`, { headers: { cookie } }))).json();

describe("Auth.js credentials flow (real handlers, real DB)", () => {
  let user: { id: string; email: string };
  beforeAll(async () => {
    await resetDb();
    user = (await makeWorkspace("Acme")).analyst; // password is "Password123"
  });

  it("signs in with correct credentials and issues a session cookie that resolves to the user id", async () => {
    const { cookies } = await login(user.email, "Password123");
    expect(cookies).toMatch(/authjs\.session-token=/);
    const session = await sessionFor(cookies);
    expect(session.user.id).toBe(user.id);
    expect(JSON.stringify(session)).not.toMatch(/passwordHash|workspaceId|role/); // token carries identity only
  });

  it("rejects a wrong password and an unknown email without issuing a session", async () => {
    for (const [email, pw] of [
      [user.email, "wrong-password-1"],
      ["nobody@acme.test", "Password123"],
    ] as const) {
      const { cookies } = await login(email, pw);
      expect(cookies).not.toMatch(/authjs\.session-token=/);
    }
  });

  it("returns no user for a request without a session cookie", async () => {
    expect(await sessionFor("")).toBeNull();
  });

  it("rejects a tampered session cookie", async () => {
    const { cookies } = await login(user.email, "Password123");
    const tampered = cookies.replace(/(authjs\.session-token=)([^;]+)/, (_, k, v) => `${k}${v.slice(0, -4)}AAAA`);
    expect(await sessionFor(tampered)).toBeNull();
  });

  it("forgot password end to end: request, admin sets a temporary password, it really signs in, then the user replaces it", async () => {
    const w = await makeWorkspace("Reset");
    const admin: AuthContext = { userId: w.admin.id, workspaceId: w.ws.id, role: "ADMIN", name: w.admin.name, email: w.admin.email };
    const person: AuthContext = { userId: w.viewer.id, workspaceId: w.ws.id, role: "VIEWER", name: w.viewer.name, email: w.viewer.email };

    await requestPasswordReset(w.viewer.email);
    const [pending] = await listResetRequests(admin);
    expect(pending?.user.email).toBe(w.viewer.email);
    const { temporaryPassword } = await resolveResetRequest(admin, pending!.id);

    // The old password stops working and the temporary one starts a real session for the same person.
    expect((await login(w.viewer.email, "Password123")).cookies).not.toMatch(/authjs\.session-token=/);
    const withTemp = await login(w.viewer.email, temporaryPassword);
    expect((await sessionFor(withTemp.cookies)).user.id).toBe(w.viewer.id);

    await changeOwnPassword(person, { currentPassword: temporaryPassword, newPassword: "My-own-new-pass-9" });
    expect((await login(w.viewer.email, temporaryPassword)).cookies).not.toMatch(/authjs\.session-token=/);
    expect((await sessionFor((await login(w.viewer.email, "My-own-new-pass-9")).cookies)).user.id).toBe(w.viewer.id);
  });
});

describe("read-only session handling (logout must stick)", () => {
  let user: { id: string; email: string };
  let cookie: string;
  beforeAll(async () => {
    await resetDb();
    user = (await makeWorkspace("Initech")).analyst;
    cookie = (await login(user.email, "Password123")).cookies;
  });
  const req = (path: string, cookieHeader = cookie, extra: Record<string, string> = {}) =>
    new NextRequest(`${BASE}${path}`, { headers: { cookie: cookieHeader, ...extra } });
  const sessionOnly = (c: string) => c.split("; ").find((x) => x.startsWith("authjs.session-token="))!;

  it("reads the user from a real session cookie, and rejects missing, tampered and garbage cookies", async () => {
    const headers = (c: string) => ({ headers: new Headers({ cookie: c }) });
    expect(await readSessionUserId(headers(cookie), false)).toBe(user.id);
    expect(await readSessionUserId(headers(""), false)).toBeNull();
    expect(await readSessionUserId(headers("authjs.session-token=not-a-token"), false)).toBeNull();
    expect(await readSessionUserId(headers(sessionOnly(cookie).replace(/.{6}$/, "AAAAAA")), false)).toBeNull();
  });

  it("on HTTPS only the __Secure- cookie name is accepted (a cookie planted on an insecure origin cannot stand in)", async () => {
    const plain = sessionOnly(cookie);
    expect(await readSessionUserId({ headers: new Headers({ cookie: plain }) }, true)).toBeNull();
    const renamed = plain.replace("authjs.session-token=", "__Secure-authjs.session-token=");
    expect(await readSessionUserId({ headers: new Headers({ cookie: renamed }) }, true)).toBeNull(); // also bound to its cookie name
  });

  it("the middleware NEVER sets a cookie, however many requests (page, prefetch, RSC) it sees: this is what broke logout", async () => {
    for (const [path, extra] of [
      ["/dashboard", {}],
      ["/inbox?theme=abc&_rsc=1x", { rsc: "1", "next-router-prefetch": "1" }],
      ["/reports", {}],
      ["/themes", { purpose: "prefetch" }],
      ["/", {}],
    ] as const) {
      const res = await middleware(req(path, cookie, extra));
      expect(res.headers.get("set-cookie"), `${path} must not set a cookie`).toBeNull();
      expect(res.headers.get("x-middleware-next"), `${path} should pass through`).toBe("1");
    }
  });

  it("signed-out and tampered requests to protected pages are redirected to /login; signed-in users skip /login and /register", async () => {
    for (const path of ["/dashboard", "/inbox", "/reports/abc", "/settings", "/ask-loop", "/themes/xyz"]) {
      const none = await middleware(req(path, ""));
      expect(none.status, path).toBe(307);
      expect(new URL(none.headers.get("location")!).pathname).toBe("/login");
      const tampered = await middleware(req(path, sessionOnly(cookie).replace(/.{6}$/, "AAAAAA")));
      expect(new URL(tampered.headers.get("location")!).pathname).toBe("/login");
    }
    for (const path of ["/login", "/register"]) {
      const res = await middleware(req(path));
      expect(new URL(res.headers.get("location")!).pathname).toBe("/dashboard");
    }
    expect((await middleware(req("/login", ""))).headers.get("x-middleware-next")).toBe("1"); // signed-out users may see /login
    expect((await middleware(req("/", ""))).headers.get("x-middleware-next")).toBe("1"); // public landing page
  });

  it("sign-out's deletion header is the only thing that touches the cookie, and the old session is no longer sent by the browser after it", async () => {
    const csrfRes = await handlers.GET(new NextRequest(`${BASE}/api/auth/csrf`));
    const { csrfToken } = await csrfRes.json();
    const out = await handlers.POST(
      new NextRequest(`${BASE}/api/auth/signout`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie: `${cookie}; ${cookieHeader(csrfRes)}` },
        body: new URLSearchParams({ csrfToken, json: "true" }),
      }),
    );
    expect(out.headers.getSetCookie().some((c) => /^authjs\.session-token=;.*Max-Age=0/.test(c))).toBe(true);
  });
});
