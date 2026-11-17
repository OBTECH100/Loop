import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb } from "../helpers/db";
import { changeOwnPassword, requestPasswordReset, resolveResetRequest, listResetRequests } from "@/services/password.service";
import type { AuthContext } from "@/lib/session";
import { handlers } from "@/lib/auth";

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
