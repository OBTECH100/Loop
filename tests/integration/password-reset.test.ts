import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import * as forgotRoute from "@/app/api/auth/forgot-password/route";
import * as listRoute from "@/app/api/workspaces/password-resets/route";
import * as resolveRoute from "@/app/api/workspaces/password-resets/[id]/route";
import * as changeRoute from "@/app/api/account/password/route";
import { generateTemporaryPassword } from "@/lib/temp-password";
import { passwordSchema } from "@/lib/validations/auth";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const forgot = (email: string) => forgotRoute.POST(jsonReq("POST", { email }));
const open = () => testPrisma.passwordResetRequest.count({ where: { resolvedAt: null } });

beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  asUser(null);
});

describe("temporary passwords", () => {
  it("always satisfy the password policy and avoid look-alike characters", () => {
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(passwordSchema.safeParse(p).success).toBe(true);
      expect(p).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
    }
    expect(new Set(Array.from({ length: 50 }, generateTemporaryPassword)).size).toBe(50);
  });
});

describe("POST /api/auth/forgot-password (public)", () => {
  it("answers identically for a known and an unknown email, so it cannot reveal who has an account", async () => {
    const known = await json(await forgot(A.viewer.email));
    const unknown = await json(await forgot("nobody@nowhere.test"));
    expect(known).toEqual(unknown);
    expect(known.status).toBe(202);
  });
  it("records one open request for a real user, and repeating it changes nothing", async () => {
    await forgot(A.viewer.email);
    await forgot(A.viewer.email.toUpperCase());
    await forgot(A.viewer.email);
    expect(await open()).toBe(1);
    const row = await testPrisma.passwordResetRequest.findFirstOrThrow();
    expect(row.workspaceId).toBe(A.ws.id);
    expect(row.userId).toBe(A.viewer.id);
  });
  it("records nothing for an unknown email, and rejects a malformed one", async () => {
    await forgot("nobody@nowhere.test");
    expect(await open()).toBe(0);
    expect((await json(await forgotRoute.POST(jsonReq("POST", { email: "not-an-email" })))).status).toBe(400);
  });
});

describe("admin handling of requests", () => {
  beforeEach(async () => {
    await forgot(A.viewer.email);
    await forgot(B.viewer.email);
  });

  it("lists only the caller's own workspace's open requests, and only for admins", async () => {
    asUser(A.admin.id);
    const { status, body } = await json(await listRoute.GET(jsonReq("GET")));
    expect(status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].user.email).toBe(A.viewer.email);
    expect(JSON.stringify(body)).not.toContain(B.viewer.email);
    expect(JSON.stringify(body)).not.toContain("passwordHash");

    for (const u of [A.analyst, A.viewer]) {
      asUser(u.id);
      expect((await listRoute.GET(jsonReq("GET"))).status).toBe(403);
    }
    asUser(null);
    expect((await listRoute.GET(jsonReq("GET"))).status).toBe(401);
  });

  it("resolving sets a working temporary password once, closes the request, and records who did it", async () => {
    asUser(A.admin.id);
    const id = (await testPrisma.passwordResetRequest.findFirstOrThrow({ where: { workspaceId: A.ws.id } })).id;
    const { status, body } = await json(await resolveRoute.POST(jsonReq("POST"), params(id)));
    expect(status).toBe(200);
    const temp: string = body.data.temporaryPassword;
    expect(body.data.user.email).toBe(A.viewer.email);

    const user = await testPrisma.user.findUniqueOrThrow({ where: { id: A.viewer.id } });
    expect(await bcrypt.compare(temp, user.passwordHash)).toBe(true);
    expect(await bcrypt.compare("Password123", user.passwordHash)).toBe(false); // the old password no longer works
    expect(user.passwordHash).not.toContain(temp);

    const row = await testPrisma.passwordResetRequest.findUniqueOrThrow({ where: { id } });
    expect(row.resolvedAt).not.toBeNull();
    expect(row.resolvedById).toBe(A.admin.id);
    // A second attempt cannot reset it again, and the user can ask again later.
    expect((await resolveRoute.POST(jsonReq("POST"), params(id))).status).toBe(404);
    await forgot(A.viewer.email);
    expect(await testPrisma.passwordResetRequest.count({ where: { userId: A.viewer.id, resolvedAt: null } })).toBe(1);
  });

  it("an admin of another workspace cannot see, resolve or dismiss it", async () => {
    const id = (await testPrisma.passwordResetRequest.findFirstOrThrow({ where: { workspaceId: A.ws.id } })).id;
    asUser(B.admin.id);
    expect((await resolveRoute.POST(jsonReq("POST"), params(id))).status).toBe(404);
    expect((await resolveRoute.DELETE(jsonReq("DELETE"), params(id))).status).toBe(404);
    const before = await testPrisma.user.findUniqueOrThrow({ where: { id: A.viewer.id } });
    expect(await bcrypt.compare("Password123", before.passwordHash)).toBe(true); // untouched
  });

  it("non-admins cannot resolve", async () => {
    const id = (await testPrisma.passwordResetRequest.findFirstOrThrow({ where: { workspaceId: A.ws.id } })).id;
    asUser(A.analyst.id);
    expect((await resolveRoute.POST(jsonReq("POST"), params(id))).status).toBe(403);
  });

  it("dismissing closes the request without touching the password", async () => {
    asUser(A.admin.id);
    const id = (await testPrisma.passwordResetRequest.findFirstOrThrow({ where: { workspaceId: A.ws.id } })).id;
    expect((await resolveRoute.DELETE(jsonReq("DELETE"), params(id))).status).toBe(200);
    const u = await testPrisma.user.findUniqueOrThrow({ where: { id: A.viewer.id } });
    expect(await bcrypt.compare("Password123", u.passwordHash)).toBe(true);
    expect((await json(await listRoute.GET(jsonReq("GET")))).body.data).toHaveLength(0);
  });
});

describe("POST /api/account/password", () => {
  const change = (currentPassword: string, newPassword: string) => changeRoute.POST(jsonReq("POST", { currentPassword, newPassword }));

  it("changes the password when the current one is right, for any role", async () => {
    asUser(A.viewer.id);
    expect((await change("Password123", "Brand-new-pass-77")).status).toBe(200);
    const u = await testPrisma.user.findUniqueOrThrow({ where: { id: A.viewer.id } });
    expect(await bcrypt.compare("Brand-new-pass-77", u.passwordHash)).toBe(true);
    expect(await bcrypt.compare("Password123", u.passwordHash)).toBe(false);
  });
  it("rejects a wrong current password with a field error, and leaves the password alone", async () => {
    asUser(A.viewer.id);
    const { status, body } = await json(await change("wrong-current-1", "Brand-new-pass-77"));
    expect(status).toBe(400);
    expect(body.error.details.currentPassword[0]).toContain("not correct");
    const u = await testPrisma.user.findUniqueOrThrow({ where: { id: A.viewer.id } });
    expect(await bcrypt.compare("Password123", u.passwordHash)).toBe(true);
  });
  it("enforces the password policy and requires sign-in", async () => {
    asUser(A.viewer.id);
    expect((await change("Password123", "short1")).status).toBe(400);
    expect((await change("Password123", "onlyletterslong")).status).toBe(400);
    expect((await change("Password123", "Password123")).status).toBe(400);
    asUser(null);
    expect((await change("Password123", "Brand-new-pass-77")).status).toBe(401);
  });
  it("only ever changes the signed-in user's own password", async () => {
    asUser(A.viewer.id);
    await change("Password123", "Brand-new-pass-77");
    const other = await testPrisma.user.findUniqueOrThrow({ where: { id: A.analyst.id } });
    expect(await bcrypt.compare("Password123", other.passwordHash)).toBe(true);
  });
});
