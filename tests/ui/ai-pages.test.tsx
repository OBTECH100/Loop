import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { asUser, authMock, jsonReq, params } from "../helpers/http";

vi.mock("@/lib/auth", () => authMock());
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/db")).testPrisma }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/",
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";
import { feedbackHash } from "@/lib/server-utils";
import { mockRuntime } from "../helpers/ai";
import { setAIRuntimeForTests } from "@/lib/ai";
import ThemesPage from "@/app/(dashboard)/themes/page";
import ThemeDetailPage from "@/app/(dashboard)/themes/[id]/page";
import AskLoopPage from "@/app/(dashboard)/ask-loop/page";
import InboxPage from "@/app/(dashboard)/inbox/page";
import FeedbackDetailPage from "@/app/(dashboard)/inbox/[id]/page";
import SettingsPage from "@/app/(dashboard)/settings/page";
import * as feedbackIdRoute from "@/app/api/feedback/[id]/route";

const render = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(await page);
const as = async (role: "ADMIN" | "ANALYST" | "VIEWER") => {
  const u = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
  asUser(u.id);
};

let wsId: string, themeId: string, failedId: string, reviewId: string;
let outsider: { id: string };

beforeAll(async () => {
  await resetDb();
  wsId = (await seedDemoWorkspace(testPrisma)).workspaceId;
  themeId = (await testPrisma.theme.findFirstOrThrow({ where: { workspaceId: wsId, name: "Feature requests" } })).id;
  const mk = (content: string, data: object) =>
    testPrisma.feedback.create({
      data: {
        workspaceId: wsId,
        content,
        channel: "SUPPORT_TICKET",
        submittedAt: new Date(),
        contentHash: feedbackHash(content, "SUPPORT_TICKET", undefined, new Date()),
        ...data,
      },
    });
  failedId = (
    await mk("Waiting item that failed once", {
      classificationStatus: "FAILED",
      classificationAttempts: 1,
      classificationError: "The AI provider returned HTTP 429.",
    })
  ).id;
  reviewId = (
    await mk("Item that exhausted its retries", {
      classificationStatus: "NEEDS_REVIEW",
      classificationAttempts: 3,
      classificationError: "The AI provider returned HTTP 401. Check the API key.",
    })
  ).id;
  await mk("A brand new pending item", {});
  outsider = (await makeWorkspace("Globex")).admin;
});

describe("themes pages", () => {
  it("lists themes with mention counts, spike badge, sentiment split and links, and says the AI is a demo", async () => {
    await as("VIEWER");
    const html = await render(ThemesPage({ searchParams: {} }));
    expect(html).toContain("Feature requests");
    expect(html).toMatch(/>3<span[^>]*>\s*mentions/);
    expect(html).toContain("Spike");
    expect(html).toContain(`/inbox?theme=${themeId}`);
    expect(html).toContain("Demo AI");
    expect(html).toMatch(/aria-label="\d+ positive, \d+ neutral, \d+ negative"/);
  });

  it("an empty workspace gets a helpful empty state and none of another workspace's themes", async () => {
    asUser(outsider.id);
    const html = await render(ThemesPage({ searchParams: {} }));
    expect(html).toContain("No themes in this period");
    expect(html).not.toContain("Feature requests");
  });

  it("detail page shows stats and recent feedback; a foreign or unknown theme id is not found", async () => {
    await as("VIEWER");
    const html = await render(ThemeDetailPage({ params: { id: themeId }, searchParams: {} }));
    expect(html).toContain("Mentions over time");
    expect(html).toContain("Recent feedback");
    expect(html).toContain("SAML");
    asUser(outsider.id);
    await expect(ThemeDetailPage({ params: { id: themeId }, searchParams: {} })).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(ThemeDetailPage({ params: { id: "nope" }, searchParams: {} })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("Ask LOOP page", () => {
  it("renders for every role with suggested questions and the demo-AI notice; signed-out users are redirected", async () => {
    for (const role of ["VIEWER", "ANALYST", "ADMIN"] as const) {
      await as(role);
      const html = await render(AskLoopPage());
      expect(html).toContain("What are customers complaining about most?");
      expect(html).toContain("Demo AI");
      expect(html).toContain('for="ask-input"');
    }
    asUser(null);
    await expect(AskLoopPage()).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("classification state in the inbox", () => {
  it("analysts see the queue banner and retry controls; viewers see neither", async () => {
    await as("ANALYST");
    const a = await render(InboxPage({ searchParams: {} }));
    expect(a).toMatch(/2 items are waiting for AI classification/); // the new item and the failed one are retryable
    expect(a).toContain("Classify now");
    expect(a).toContain("1 needs review");
    expect(a).toContain("Classification failed, will retry");
    expect(a).toContain("Retry");
    await as("VIEWER");
    const v = await render(InboxPage({ searchParams: {} }));
    expect(v).not.toContain("Classify now");
    expect(v).not.toContain("waiting for AI classification");
    expect(v).not.toContain("Retry");
    expect(v).not.toContain("HTTP 429"); // failure details are hidden from read-only roles
  });

  it("detail page shows the failure and a manual reclassify button to analysts only", async () => {
    await as("ANALYST");
    const a = await render(FeedbackDetailPage({ params: { id: reviewId } }));
    expect(a).toContain("Needs review: automatic retries are exhausted");
    expect(a).toContain("Last classification error");
    expect(a).toContain("Classify now");
    await as("VIEWER");
    const v = await render(FeedbackDetailPage({ params: { id: reviewId } }));
    expect(v).toContain("Needs review");
    expect(v).not.toContain("Last classification error");
    expect(v).not.toContain("Classify now");
  });

  it("the API hides failure details from viewers too, not just the page", async () => {
    await as("ANALYST");
    expect((await (await feedbackIdRoute.GET(jsonReq("GET"), params(failedId))).json()).data.classificationError).toContain("HTTP 429");
    await as("VIEWER");
    expect((await (await feedbackIdRoute.GET(jsonReq("GET"), params(failedId))).json()).data.classificationError).toBeNull();
  });
});

describe("settings AI panel", () => {
  it("shows the provider and the maintenance actions to analysts; viewers see them disabled", async () => {
    await as("ANALYST");
    const a = await render(SettingsPage());
    expect(a).toContain("Provider: <strong>mock</strong>");
    expect(a).toContain("Generate missing embeddings");
    expect(a).toContain("Update themes");
    expect(a).toMatch(/>Run</);
    await as("VIEWER");
    const v = await render(SettingsPage());
    expect(v).toContain("Only admins and analysts can run these.");
    expect(v).not.toMatch(/>Run</);
  });
});

describe("provider notices", () => {
  const FREE =
    "Gemini free tier: Google may use prompts and responses to improve its products. Use demo or simulated data only, not real customer feedback.";
  const withGemini = (over: object = {}) =>
    setAIRuntimeForTests(
      mockRuntime({ provider: "gemini", isLive: true, llmModel: "gemini-3.5-flash-lite", maxBatch: 4, dataNotice: FREE, ...over }),
    );
  afterAll(() => setAIRuntimeForTests(null));

  it("a Gemini free-tier user sees the data-use warning (and no 'Demo AI' banner) on Ask LOOP and Settings", async () => {
    withGemini();
    await as("ANALYST");
    for (const html of [await render(AskLoopPage()), await render(SettingsPage())]) {
      expect(html).toContain("Google may use prompts and responses to improve its products");
      expect(html).toContain("demo or simulated data only");
      expect(html).not.toContain("Demo AI");
    }
    expect(await render(SettingsPage())).toContain("Provider: <strong>gemini</strong>");
  });

  it("a paid Gemini key shows no warning at all, and the offline mock still says Demo AI", async () => {
    withGemini({ dataNotice: undefined });
    await as("VIEWER");
    const paid = await render(AskLoopPage());
    expect(paid).not.toContain("Google may use");
    expect(paid).not.toContain("Demo AI");
    setAIRuntimeForTests(null);
    expect(await render(AskLoopPage())).toContain("Demo AI");
  });
});
