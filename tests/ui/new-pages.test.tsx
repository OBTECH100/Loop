import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { asUser, authMock } from "../helpers/http";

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

import { resetDb, testPrisma } from "../helpers/db";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";
import LandingPage from "@/app/(marketing)/page";
import ThemesPage from "@/app/(dashboard)/themes/page";
import ThemeDetailPage from "@/app/(dashboard)/themes/[id]/page";
import AnalyticsPage from "@/app/(dashboard)/analytics/page";
import AskLoopPage from "@/app/(dashboard)/ask-loop/page";
import ReportsPage from "@/app/(dashboard)/reports/page";
import AdminPage from "@/app/(dashboard)/admin/page";
import DashboardPage from "@/app/(dashboard)/dashboard/page";
import { LoginForm } from "@/components/auth/login-form";
import { RegisterForm } from "@/components/auth/register-form";

const render = async (page: Promise<React.ReactElement> | React.ReactElement) => renderToStaticMarkup(await page);
const as = async (role: "ADMIN" | "ANALYST" | "VIEWER") => {
  const u = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
  asUser(u.id);
};
let themeId: string;

beforeAll(async () => {
  await resetDb();
  await seedDemoWorkspace(testPrisma);
  themeId = (await testPrisma.theme.findFirstOrThrow({ where: { name: "Feature requests" } })).id;
});

describe("public pages", () => {
  it("landing page carries the brief's headline, sections and CTAs, and labels its preview as sample data", async () => {
    const html = await render(LandingPage());
    expect(html).toContain("Turn customer feedback into your next");
    expect(html).toContain("big opportunity.");
    expect(html).toContain("Switch to dark theme"); // theme toggle is available before login
    for (const f of [
      "AI feedback classification",
      "Intelligent theme discovery",
      "Customer sentiment analytics",
      "Ask LOOP assistant",
      "Voice-of-customer reports",
      "Centralized feedback management",
    ])
      expect(html).toContain(f);
    expect(html).toContain("Get started");
    expect(html).toContain("Explore features");
    expect(html).toContain("sample");
  });

  it("login and register forms expose labelled fields and the required controls", () => {
    const login = renderToStaticMarkup(<LoginForm />);
    expect(login).toContain("Welcome back");
    expect(login).toContain("Remember me");
    expect(login).toContain("Forgot password?");
    expect(login).toContain('aria-label="Show password"');
    const reg = renderToStaticMarkup(<RegisterForm />);
    for (const label of [
      "Create your workspace",
      "Step 1 of 2",
      "Full name",
      "Work email",
      "Confirm password",
      "Suggest a strong password",
      "Continue",
    ])
      expect(reg).toContain(label);
  });
});

describe("themes", () => {
  it("lists seeded themes with real counts and the four summary cards", async () => {
    await as("VIEWER");
    const html = await render(ThemesPage({ searchParams: {} }));
    for (const k of ["Total themes", "Emerging themes", "Growing themes", "Declining themes"]) expect(html).toContain(k);
    expect(html).toContain("Feature requests");
    expect(html).toContain("Enterprise security");
    expect(html).toContain("Theme map");
    expect(html).toContain("Bubble area");
    expect(html).toContain("Feature requests: 3 mentions"); // bubble is keyboard and screen-reader accessible
  });
  it("theme detail shows the theme and its related feedback, and 404s for an unknown or foreign id", async () => {
    await as("VIEWER");
    const html = await render(ThemeDetailPage({ params: { id: themeId }, searchParams: {} }));
    expect(html).toContain("Feature requests");
    expect(html).toContain("Related feedback");
    await expect(ThemeDetailPage({ params: { id: "nope" }, searchParams: {} })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("analytics", () => {
  it("renders every requested section from real data", async () => {
    await as("ANALYST");
    const html = await render(AnalyticsPage({ searchParams: {} }));
    for (const k of [
      "Feedback volume trends",
      "Activity calendar",
      "Sentiment over time",
      "Channel performance",
      "Theme performance",
      "Customer complaints",
      "Positive feedback",
      "Emerging issues",
      "Date comparison",
    ])
      expect(html).toContain(k);
    expect(html).toContain("charged twice");
  });
  it("sentiment and theme filters narrow the data", async () => {
    await as("ANALYST");
    const html = await render(AnalyticsPage({ searchParams: { sentiment: "POSITIVE" } }));
    expect(html).not.toContain("charged twice"); // a negative item
    const themed = await render(AnalyticsPage({ searchParams: { theme: themeId } }));
    expect(themed).toMatch(/text-3xl[^>]*>3</);
  });
  it("explains invalid filters instead of crashing", async () => {
    await as("ANALYST");
    expect(await render(AnalyticsPage({ searchParams: { from: "2026-03-01" } }))).toContain("Provide both from and to");
  });
});

describe("ask loop, reports and administration", () => {
  it("Ask LOOP states plainly that it is a preview without an AI model", async () => {
    await as("VIEWER");
    const html = await render(AskLoopPage());
    expect(html).toContain("Preview mode");
    expect(html).toContain("No AI model is connected");
    expect(html).toContain("What are customers complaining about most?");
  });
  it("reports page: analysts get the generator, viewers do not", async () => {
    await as("ANALYST");
    expect(await render(ReportsPage())).toContain("Generate report");
    await as("VIEWER");
    const v = await render(ReportsPage());
    expect(v).not.toContain("Generate report");
    expect(v).toContain("Viewers can read saved reports");
  });
  it("administration is admin-only", async () => {
    await as("ADMIN");
    const html = await render(AdminPage());
    expect(html).toContain("Invite member");
    expect(html).toContain("Team members");
    await as("ANALYST");
    await expect(AdminPage()).rejects.toThrow("NEXT_REDIRECT:/dashboard");
  });
});

describe("dashboard focus and setup", () => {
  it("shows one rule-based focus item chosen from the real numbers", async () => {
    await as("ANALYST");
    const html = await render(DashboardPage({ searchParams: {} }));
    expect(html).toContain("Your focus today");
    expect(html).toContain("rule-based");
    // Seeded "Feature requests" has 3 mentions against 0 before, so it is the spike to look into.
    expect(html).toContain("Look into");
    expect(html).toContain("Feature requests");
  });
  it("setup flags come from real counts (the checklist itself mounts on the client)", async () => {
    await as("ANALYST");
    const u = await testPrisma.user.findFirstOrThrow({ where: { role: "ANALYST" } });
    const { getDashboardExtras } = await import("@/services/dashboard.service");
    const { analyticsQuerySchema } = await import("@/lib/validations/analytics");
    const { getAuthContext } = await import("@/lib/session");
    asUser(u.id);
    const extras = await getDashboardExtras((await getAuthContext())!, analyticsQuerySchema.parse({}));
    expect(extras.setup).toEqual({ hasFeedback: true, hasTeammate: true, hasReport: false });
  });
});
