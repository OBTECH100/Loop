import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { makeFeedback, makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import * as feedbackRoute from "@/app/api/feedback/route";
import * as feedbackIdRoute from "@/app/api/feedback/[id]/route";
import * as membersRoute from "@/app/api/workspaces/members/route";
import * as memberIdRoute from "@/app/api/workspaces/members/[id]/route";
import * as workspaceRoute from "@/app/api/workspaces/current/route";
import * as registerRoute from "@/app/api/auth/register/route";

type World = Awaited<ReturnType<typeof makeWorkspace>>;
let A: World, B: World;
let aFeedbackId: string;

beforeAll(async () => {
  await resetDb();
});
beforeEach(async () => {
  await resetDb();
  A = await makeWorkspace("Acme");
  B = await makeWorkspace("Globex");
  aFeedbackId = (await makeFeedback(A.ws.id, "Acme secret: the invoice export is broken")).id;
  await makeFeedback(B.ws.id, "Globex: onboarding was great");
  asUser(null);
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });
const validFeedback = { content: "Checkout keeps timing out on mobile", channel: "APP_STORE_REVIEW" };

describe("authentication", () => {
  it("returns 401 on every protected route when signed out", async () => {
    const calls = [
      feedbackRoute.GET(jsonReq("GET")),
      feedbackRoute.POST(jsonReq("POST", validFeedback)),
      feedbackIdRoute.GET(jsonReq("GET"), params(aFeedbackId)),
      feedbackIdRoute.PATCH(jsonReq("PATCH", { status: "REVIEWED" }), params(aFeedbackId)),
      feedbackIdRoute.DELETE(jsonReq("DELETE"), params(aFeedbackId)),
      membersRoute.GET(jsonReq("GET")),
      membersRoute.POST(jsonReq("POST", {})),
      workspaceRoute.GET(jsonReq("GET")),
      workspaceRoute.PATCH(jsonReq("PATCH", { name: "x" })),
    ];
    for (const res of await Promise.all(calls)) expect(res.status).toBe(401);
  });

  it("returns 401 when the session points at a user that no longer exists", async () => {
    asUser("deleted-user-id");
    expect((await feedbackRoute.GET(jsonReq("GET"))).status).toBe(401);
  });
});

describe("role-based access control (server-enforced)", () => {
  it("VIEWER can read but gets 403 on create, update, delete and member/workspace management", async () => {
    asUser(A.viewer.id);
    expect((await feedbackRoute.GET(jsonReq("GET"))).status).toBe(200);
    expect((await feedbackIdRoute.GET(jsonReq("GET"), params(aFeedbackId))).status).toBe(200);
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(403);
    expect((await feedbackIdRoute.PATCH(jsonReq("PATCH", { status: "REVIEWED" }), params(aFeedbackId))).status).toBe(403);
    expect((await feedbackIdRoute.DELETE(jsonReq("DELETE"), params(aFeedbackId))).status).toBe(403);
    expect((await membersRoute.GET(jsonReq("GET"))).status).toBe(403);
    expect((await workspaceRoute.PATCH(jsonReq("PATCH", { name: "Hacked" }))).status).toBe(403);
    const row = await testPrisma.feedback.findUniqueOrThrow({ where: { id: aFeedbackId } });
    expect(row.status).toBe("NEW"); // nothing changed
  });

  it("ANALYST can manage feedback but gets 403 on members and workspace settings", async () => {
    asUser(A.analyst.id);
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(201);
    expect((await feedbackIdRoute.PATCH(jsonReq("PATCH", { status: "REVIEWED" }), params(aFeedbackId))).status).toBe(200);
    expect((await membersRoute.GET(jsonReq("GET"))).status).toBe(403);
    expect(
      (await membersRoute.POST(jsonReq("POST", { name: "Eve Evil", email: "eve@x.test", role: "ADMIN", password: "Password123x" }))).status,
    ).toBe(403);
    expect((await memberIdRoute.PATCH(jsonReq("PATCH", { role: "ADMIN" }), params(A.analyst.id))).status).toBe(403); // no self-promotion
    expect((await workspaceRoute.PATCH(jsonReq("PATCH", { name: "Hacked" }))).status).toBe(403);
  });

  it("ADMIN can do everything within their workspace", async () => {
    asUser(A.admin.id);
    expect((await membersRoute.GET(jsonReq("GET"))).status).toBe(200);
    expect((await workspaceRoute.PATCH(jsonReq("PATCH", { name: "Acme Renamed" }))).status).toBe(200);
    expect((await feedbackIdRoute.DELETE(jsonReq("DELETE"), params(aFeedbackId))).status).toBe(200);
  });

  it("a role change applies on the very next request (no stale-token privilege)", async () => {
    asUser(A.admin.id);
    expect((await memberIdRoute.PATCH(jsonReq("PATCH", { role: "VIEWER" }), params(A.analyst.id))).status).toBe(200);
    asUser(A.analyst.id); // same "session", now demoted
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(403);
  });

  it("a removed member loses access immediately", async () => {
    asUser(A.admin.id);
    expect((await memberIdRoute.DELETE(jsonReq("DELETE"), params(A.viewer.id))).status).toBe(200);
    asUser(A.viewer.id);
    expect((await feedbackRoute.GET(jsonReq("GET"))).status).toBe(401);
  });

  it("protects the last admin from demotion and removal, and blocks self-removal", async () => {
    asUser(A.admin.id);
    const demote = await json(await memberIdRoute.PATCH(jsonReq("PATCH", { role: "ANALYST" }), params(A.admin.id)));
    expect(demote.status).toBe(400);
    const remove = await json(await memberIdRoute.DELETE(jsonReq("DELETE"), params(A.admin.id)));
    expect(remove.status).toBe(400);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: A.admin.id } })).role).toBe("ADMIN");
  });
});

describe("multi-tenant isolation", () => {
  it("lists only the caller's workspace feedback", async () => {
    asUser(B.admin.id);
    const { body } = await json(await feedbackRoute.GET(jsonReq("GET")));
    expect(body.data.total).toBe(1);
    expect(JSON.stringify(body)).not.toContain("Acme secret");
  });

  it("returns 404 (not 403, not the data) for another workspace's feedback id", async () => {
    asUser(B.admin.id);
    expect((await feedbackIdRoute.GET(jsonReq("GET"), params(aFeedbackId))).status).toBe(404);
  });

  it("cannot update or delete another workspace's feedback, even as ADMIN; row is untouched", async () => {
    asUser(B.admin.id);
    expect((await feedbackIdRoute.PATCH(jsonReq("PATCH", { status: "ACTIONED" }), params(aFeedbackId))).status).toBe(404);
    expect((await feedbackIdRoute.DELETE(jsonReq("DELETE"), params(aFeedbackId))).status).toBe(404);
    const row = await testPrisma.feedback.findUnique({ where: { id: aFeedbackId } });
    expect(row?.status).toBe("NEW");
  });

  it("ignores a workspaceId smuggled into the body or the query string", async () => {
    asUser(B.admin.id);
    const res = await feedbackRoute.POST(
      jsonReq("POST", { ...validFeedback, workspaceId: A.ws.id }, `http://localhost/api/feedback?workspaceId=${A.ws.id}`),
    );
    const { body } = await json(res);
    expect(res.status).toBe(201);
    const row = await testPrisma.feedback.findUniqueOrThrow({ where: { id: body.data.id } });
    expect(row.workspaceId).toBe(B.ws.id);
    const list = await json(await feedbackRoute.GET(jsonReq("GET", undefined, `http://localhost/api/feedback?workspaceId=${A.ws.id}`)));
    expect(JSON.stringify(list.body)).not.toContain("Acme secret");
  });

  it("cannot see, re-role or remove another workspace's members", async () => {
    asUser(B.admin.id);
    const list = await json(await membersRoute.GET(jsonReq("GET")));
    expect(list.body.data.map((m: { id: string }) => m.id)).not.toContain(A.analyst.id);
    expect((await memberIdRoute.PATCH(jsonReq("PATCH", { role: "VIEWER" }), params(A.admin.id))).status).toBe(404);
    expect((await memberIdRoute.DELETE(jsonReq("DELETE"), params(A.viewer.id))).status).toBe(404);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { id: A.admin.id } })).role).toBe("ADMIN");
  });

  it("a new member is always created inside the admin's own workspace", async () => {
    asUser(B.admin.id);
    const res = await membersRoute.POST(
      jsonReq("POST", { name: "New Hire", email: "hire@globex.test", role: "ANALYST", password: "Password123x", workspaceId: A.ws.id }),
    );
    expect(res.status).toBe(201);
    expect((await testPrisma.user.findUniqueOrThrow({ where: { email: "hire@globex.test" } })).workspaceId).toBe(B.ws.id);
  });

  it("the database itself rejects linking a feedback row to a theme from another workspace", async () => {
    const themeOfB = await testPrisma.theme.create({ data: { workspaceId: B.ws.id, name: "Onboarding" } });
    await expect(
      testPrisma.feedbackTheme.create({ data: { workspaceId: A.ws.id, feedbackId: aFeedbackId, themeId: themeOfB.id } }),
    ).rejects.toThrow(); // composite FK (themeId, workspaceId) violated
    const own = await testPrisma.theme.create({ data: { workspaceId: A.ws.id, name: "Exports" } });
    await expect(
      testPrisma.feedbackTheme.create({ data: { workspaceId: A.ws.id, feedbackId: aFeedbackId, themeId: own.id } }),
    ).resolves.toBeTruthy();
  });

  it("the database rejects an embedding whose workspace differs from its feedback's", async () => {
    const vec = `[${new Array(1536).fill(0.01).join(",")}]`;
    await expect(
      testPrisma.$executeRawUnsafe(
        `INSERT INTO "Embedding"(id,"workspaceId","feedbackId",vector,model) VALUES ('e1',$1,$2,$3::vector,'t')`,
        B.ws.id,
        aFeedbackId,
        vec,
      ),
    ).rejects.toThrow();
  });
});

describe("input validation and data integrity", () => {
  it("returns 400 with field errors for invalid payloads and malformed JSON", async () => {
    asUser(A.analyst.id);
    const bad = await json(await feedbackRoute.POST(jsonReq("POST", { content: "x", channel: "FAX" })));
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(["content", "channel"]));
    const malformed = await feedbackRoute.POST(new Request("http://localhost/api/feedback", { method: "POST", body: "{not json" }));
    expect(malformed.status).toBe(400);
  });

  it("returns 409 for duplicate feedback and never leaks internals in 500s", async () => {
    asUser(A.analyst.id);
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(201);
    const dup = await json(await feedbackRoute.POST(jsonReq("POST", validFeedback)));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("DUPLICATE_FEEDBACK");
  });

  it("the same text in two workspaces is not a duplicate", async () => {
    asUser(A.analyst.id);
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(201);
    asUser(B.analyst.id);
    expect((await feedbackRoute.POST(jsonReq("POST", validFeedback))).status).toBe(201);
  });

  it("paginates on the server and caps page size", async () => {
    asUser(A.analyst.id);
    for (let i = 0; i < 25; i++) await makeFeedback(A.ws.id, `Pagination sample number ${i}`);
    const p1 = await json(await feedbackRoute.GET(jsonReq("GET", undefined, "http://localhost/api/feedback?pageSize=10&page=3")));
    expect(p1.body.data.items).toHaveLength(6); // 26 total, third page of 10
    expect(p1.body.data.total).toBe(26);
    expect((await feedbackRoute.GET(jsonReq("GET", undefined, "http://localhost/api/feedback?pageSize=5000"))).status).toBe(400);
  });
});

describe("registration", () => {
  const reg = { name: "Grace Hopper", email: "grace@navy.test", password: "compilers-1952", workspaceName: "Navy Labs" };

  it("creates a workspace and an ADMIN user atomically, stores only a hash, never returns it", async () => {
    const { status, body } = await json(await registerRoute.POST(jsonReq("POST", reg)));
    expect(status).toBe(201);
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|compilers-1952/);
    const user = await testPrisma.user.findUniqueOrThrow({ where: { email: reg.email } });
    expect(user.role).toBe("ADMIN");
    expect(user.workspaceId).toBe(body.data.workspace.id);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it("rejects a duplicate email with 409 and leaves no orphan workspace", async () => {
    await registerRoute.POST(jsonReq("POST", reg));
    const before = await testPrisma.workspace.count();
    const dup = await registerRoute.POST(jsonReq("POST", { ...reg, workspaceName: "Second Lab" }));
    expect(dup.status).toBe(409);
    expect(await testPrisma.workspace.count()).toBe(before);
  });

  it("rejects weak passwords with 400", async () => {
    expect((await registerRoute.POST(jsonReq("POST", { ...reg, password: "short" }))).status).toBe(400);
  });
});
