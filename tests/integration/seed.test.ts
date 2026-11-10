import { beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { resetDb, testPrisma } from "../helpers/db";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";

describe("demo seed", () => {
  beforeAll(resetDb);

  it("creates one workspace, three users with the right roles, and feedback across several channels", async () => {
    const r = await seedDemoWorkspace(testPrisma);
    const users = await testPrisma.user.findMany({ where: { workspaceId: r.workspaceId } });
    expect(users.map((u) => u.role).sort()).toEqual(["ADMIN", "ANALYST", "VIEWER"]);
    const channels = await testPrisma.feedback.groupBy({ by: ["channel"], where: { workspaceId: r.workspaceId } });
    expect(channels.length).toBe(5);
  });

  it("labels the demo feedback and links it to themes inside the same workspace", async () => {
    const r = await seedDemoWorkspace(testPrisma);
    const unlabeled = await testPrisma.feedback.count({ where: { workspaceId: r.workspaceId, sentiment: null } });
    expect(unlabeled).toBe(0);
    expect(r.themeCount).toBeGreaterThan(5);
    const links = await testPrisma.feedbackTheme.findMany({ where: { workspaceId: r.workspaceId } });
    expect(links.length).toBeGreaterThan(10);
  });

  it("embeds every demo record so Ask LOOP works with no API keys", async () => {
    const r = await seedDemoWorkspace(testPrisma);
    const rows = await testPrisma.$queryRaw<
      { n: number; models: string[] }[]
    >`SELECT count(*)::int AS n, array_agg(DISTINCT model) AS models FROM "Embedding" WHERE "workspaceId" = ${r.workspaceId}`;
    expect(rows[0].n).toBe(r.feedbackCount);
    expect(rows[0].models).toEqual(["mock-hash-1536-v1"]);
  });

  it("stores bcrypt hashes that verify against the documented demo passwords", async () => {
    for (const d of DEMO_USERS) {
      const u = await testPrisma.user.findUniqueOrThrow({ where: { email: d.email } });
      expect(u.passwordHash).not.toContain(d.password);
      expect(await bcrypt.compare(d.password, u.passwordHash)).toBe(true);
    }
  });

  it("is idempotent: running twice leaves exactly one demo workspace and the same counts", async () => {
    await seedDemoWorkspace(testPrisma);
    expect(await testPrisma.workspace.count()).toBe(1);
    expect(await testPrisma.user.count()).toBe(3);
    expect(await testPrisma.feedback.count()).toBe(12);
  });
});
