import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { resetDb, testPrisma } from "../helpers/db";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";
import { analyticsQuerySchema } from "@/lib/validations/analytics";
import { excerpt, getFocusQuote } from "@/services/dashboard.service";
import type { AuthContext } from "@/lib/session";

const ctxFor = async (role: "ADMIN" | "VIEWER", workspaceId?: string): Promise<AuthContext> => {
  const u = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
  return { userId: u.id, workspaceId: workspaceId ?? u.workspaceId, role: u.role, name: u.name, email: u.email, sessionId: null };
};
const query = analyticsQuerySchema.parse({});

beforeAll(async () => {
  await resetDb();
  await seedDemoWorkspace(testPrisma);
});

describe("getFocusQuote (the customer's words shown first on the dashboard)", () => {
  it("returns the newest message in a theme, and prefers a negative one when the theme has any", async () => {
    const ctx = await ctxFor("ADMIN");
    const theme = await testPrisma.theme.findFirstOrThrow({ where: { workspaceId: ctx.workspaceId, name: "Billing issues" } });
    const quote = await getFocusQuote(ctx, query, { themeId: theme.id });
    expect(quote).not.toBeNull();
    expect(quote!.sentiment).toBe("NEGATIVE");
    expect(quote!.content).toContain("charged twice");
  });

  it("falls back to the newest message in the theme when none is negative", async () => {
    const ctx = await ctxFor("ADMIN");
    const theme = await testPrisma.theme.findFirstOrThrow({ where: { workspaceId: ctx.workspaceId, name: "Feature requests" } });
    expect((await getFocusQuote(ctx, query, { themeId: theme.id }))?.content).toContain("bulk-edit tags");
  });

  it("can pick the newest negative item, or the newest item still waiting for review", async () => {
    const ctx = await ctxFor("ADMIN");
    expect((await getFocusQuote(ctx, query, { sentiment: "NEGATIVE" }))?.sentiment).toBe("NEGATIVE");
    expect((await getFocusQuote(ctx, query, { status: "NEW" }))?.id).toBeTruthy();
  });

  it("never returns another workspace's words, even when handed that workspace's theme id", async () => {
    const mine = await ctxFor("ADMIN");
    const other = await testPrisma.workspace.create({ data: { name: "Other Co", slug: "other-co-focus" } });
    const otherTheme = await testPrisma.theme.create({ data: { workspaceId: other.id, name: "Secret theme" } });
    await testPrisma.feedback.create({
      data: { workspaceId: other.id, content: "Another company's private complaint", channel: "SUPPORT_TICKET", contentHash: "focus-other", sentiment: "NEGATIVE", submittedAt: new Date() },
    });
    expect(await getFocusQuote(mine, query, { themeId: otherTheme.id })).toBeNull();
    const all = await getFocusQuote(mine, query, { sentiment: "NEGATIVE" });
    expect(all?.content).not.toContain("private complaint");
  });

  it("returns null when nothing matches the period or filter", async () => {
    const ctx = await ctxFor("ADMIN");
    expect(await getFocusQuote(ctx, analyticsQuerySchema.parse({ channel: "APP_STORE_REVIEW" }), { status: "ACTIONED" })).toBeNull();
    expect(await getFocusQuote(ctx, query, {}, new Date("2020-01-01"))).toBeNull();
  });
});

describe("excerpt", () => {
  it("leaves short text alone and tidies whitespace", () => {
    expect(excerpt("  Short   and\n sweet ")).toBe("Short and sweet");
  });
  it("shortens a long message at a word boundary and adds an ellipsis", () => {
    const long = "word ".repeat(100).trim();
    const out = excerpt(long, 50);
    expect(out.length).toBeLessThanOrEqual(51);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/wor…$/);
  });
});
