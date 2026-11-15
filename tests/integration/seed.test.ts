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

  it("is large and varied enough to demonstrate the product: 120+ records, 5 channels, all sentiments and statuses, many themes, 90 days", async () => {
    const r = await seedDemoWorkspace(testPrisma);
    expect(r.feedbackCount).toBeGreaterThanOrEqual(120);
    const w = { workspaceId: r.workspaceId };
    expect((await testPrisma.feedback.groupBy({ by: ["channel"], where: w })).length).toBe(5);
    expect((await testPrisma.feedback.groupBy({ by: ["sentiment"], where: w })).map((g) => g.sentiment).sort()).toEqual([
      "NEGATIVE",
      "NEUTRAL",
      "POSITIVE",
    ]);
    expect((await testPrisma.feedback.groupBy({ by: ["status"], where: w })).length).toBe(3);
    expect(r.themeCount).toBeGreaterThanOrEqual(10);
    const span = await testPrisma.feedback.aggregate({ where: w, _min: { submittedAt: true }, _max: { submittedAt: true } });
    expect((span._max.submittedAt!.getTime() - span._min.submittedAt!.getTime()) / 86_400_000).toBeGreaterThan(80);
    expect(await testPrisma.feedback.count({ where: { ...w, classificationStatus: "CLASSIFIED" } })).toBe(r.feedbackCount);
  });

  it("gives every seeded theme a description, so the Themes page looks complete on a fresh demo", async () => {
    const r = await seedDemoWorkspace(testPrisma);
    const bare = await testPrisma.theme.findMany({ where: { workspaceId: r.workspaceId, description: null }, select: { name: true } });
    expect(bare).toEqual([]);
  });

  it("is deterministic: the same moment produces the same dataset", async () => {
    const now = new Date("2026-06-01T09:00:00Z");
    await seedDemoWorkspace(testPrisma, now);
    const a = await testPrisma.feedback.findMany({
      select: { content: true, customerLabel: true, submittedAt: true, sentiment: true, status: true },
      orderBy: [{ submittedAt: "asc" }, { content: "asc" }],
    });
    await seedDemoWorkspace(testPrisma, now);
    const b = await testPrisma.feedback.findMany({
      select: { content: true, customerLabel: true, submittedAt: true, sentiment: true, status: true },
      orderBy: [{ submittedAt: "asc" }, { content: "asc" }],
    });
    expect(b).toEqual(a);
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
    expect(rows[0].models).toEqual(["mock-hash-1536-v2"]);
  });

  it("stores bcrypt hashes that verify against the documented demo passwords", async () => {
    for (const d of DEMO_USERS) {
      const u = await testPrisma.user.findUniqueOrThrow({ where: { email: d.email } });
      expect(u.passwordHash).not.toContain(d.password);
      expect(await bcrypt.compare(d.password, u.passwordHash)).toBe(true);
    }
  });

  it("is idempotent: running twice leaves exactly one demo workspace and the same counts", async () => {
    const first = await seedDemoWorkspace(testPrisma);
    await seedDemoWorkspace(testPrisma);
    expect(await testPrisma.workspace.count()).toBe(1);
    expect(await testPrisma.user.count()).toBe(3);
    expect(await testPrisma.feedback.count()).toBe(first.feedbackCount);
  });
});
