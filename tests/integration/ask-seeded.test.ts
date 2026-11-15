import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));

import { resetDb, testPrisma } from "../helpers/db";
import { mockRuntime } from "../helpers/ai";
import { setAIRuntimeForTests } from "@/lib/ai";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";
import { askLoop } from "@/services/ask.service";
import { SUGGESTED } from "@/components/ai/ask-chat";
import type { AuthContext } from "@/lib/session";

/**
 * Regression tests for a bug found in a real-browser run: with the original bucket-hashing mock embedder, an
 * unrelated question ("quantum entanglement of tulips") matched a seeded comment by hash collision once the dataset
 * had ~140 records, so the demo showed a nonsense "grounded" answer. These run against the full demo dataset.
 */
let ctx: AuthContext;
beforeAll(async () => {
  await resetDb();
  const seeded = await seedDemoWorkspace(testPrisma);
  const analyst = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS[1].email } });
  ctx = { userId: analyst.id, workspaceId: seeded.workspaceId, role: "ANALYST", name: analyst.name, email: analyst.email };
  setAIRuntimeForTests(mockRuntime());
}, 60_000);
afterAll(() => setAIRuntimeForTests(null));

describe("Ask LOOP on the full demo dataset (offline mock provider)", () => {
  it.each([
    "quantum entanglement of tulips",
    "what is the airspeed velocity of an unladen swallow",
    "recipe for sourdough bread with rye flour",
    "capital city of Mongolia",
    "how do I bake a chocolate cake",
    "zebra giraffe elephant safari",
  ])("refuses an unrelated question without inventing an answer: %s", async (q) => {
    const r = await askLoop(ctx, q);
    expect(r).toMatchObject({ grounded: false, reason: "no_evidence", sources: [] });
  });

  it.each([
    ["Why does the PDF export crash?", /export|pdf/i],
    ["What do users think about onboarding?", /onboard|setup/i],
    ["Are customers unhappy about billing and invoices?", /charg|invoice|billing|refund/i],
    ["Is search slow?", /search|slow/i],
    ["Do customers want single sign-on?", /sso|saml|sign-on/i],
  ])("answers a relevant question from matching feedback: %s", async (q, topic) => {
    const r = await askLoop(ctx, q);
    expect(r.grounded, q).toBe(true);
    expect(
      r.sources.some((s) => topic.test(s.content)),
      `no on-topic source for: ${q}`,
    ).toBe(true);
    expect(r.sources.filter((s) => s.cited).length).toBeGreaterThan(0);
  });

  it("the offline summary never repeats the same comment, even when many customers said it", async () => {
    const r = await askLoop(ctx, "Why does the PDF export crash?");
    const quotes = [...r.answer.matchAll(/“([^”]+)”/g)].map((m) => m[1].toLowerCase().trim());
    expect(quotes.length).toBeGreaterThan(1);
    expect(new Set(quotes).size).toBe(quotes.length);
  });

  it("every suggested question on the Ask LOOP page gets a grounded answer on the demo data", async () => {
    for (const q of SUGGESTED) {
      const r = await askLoop(ctx, q);
      expect(r.reason, q).toBe("ok");
      expect(r.sources.length, q).toBeGreaterThan(0);
    }
  });
});
