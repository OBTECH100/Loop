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
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { deriveWorkspaceName } from "@/components/auth/register-form";
import { requestPasswordReset } from "@/services/password.service";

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

  it("sign in screen is a professional card: logo, title, labelled fields, forgot link, one action, link to sign up", () => {
    const html = renderToStaticMarkup(<LoginPage />);
    for (const t of [
      "Welcome back",
      "Sign in to your LOOP workspace to continue.",
      "Email address",
      "Password",
      "Forgot password?",
      'href="/forgot-password"',
      "Remember me",
      "Sign in",
      "New to LOOP?",
      "Create an account",
      'href="/register"',
      'aria-label="Show password"',
    ])
      expect(html).toContain(t);
  });

  it("every field has a visible label, not just a placeholder", () => {
    for (const page of [<LoginPage key="l" />, <RegisterPage key="r" />, <ForgotPasswordPage key="f" />]) {
      const html = renderToStaticMarkup(page);
      const labels = [...html.matchAll(/<label for="([^"]+)"([^>]*)>/g)];
      expect(labels.length).toBeGreaterThan(0);
      for (const [, , attrs] of labels) expect(attrs).not.toContain("sr-only");
    }
  });

  it("the page is calm: nothing floats, drifts or glows behind the form", () => {
    const html = renderToStaticMarkup(<LoginPage />);
    expect(html).not.toMatch(/animate-(drift|float|pulse-ring)/);
  });

  it("social sign-in is shown but muted, and says so when pressed, because no provider is connected", () => {
    const html = renderToStaticMarkup(<LoginPage />);
    expect(html).toContain("Or continue with");
    for (const n of ["Facebook", "Google", "Apple"]) expect(html).toContain(`aria-label="Continue with ${n} (coming soon)"`);
    expect(html.match(/aria-disabled="true"[^>]*aria-label="Continue with/g) ?? []).toHaveLength(3);
  });

  it("create account screen has the four fields and no workspace-name field", () => {
    const html = renderToStaticMarkup(<RegisterPage />);
    for (const t of [
      "Create your account",
      "Full name",
      "Work email",
      "Password",
      "Confirm password",
      "Create account",
      "Already have an account?",
      'href="/login"',
    ])
      expect(html).toContain(t);
    expect(html).not.toContain("Workspace name");
    expect(html).toContain("renamed any time in Settings");
  });

  it("derives a sensible workspace name from the email domain, or the first name for free email", () => {
    expect(deriveWorkspaceName("Dana Admin", "dana@acme.com")).toBe("Acme");
    expect(deriveWorkspaceName("Dana Admin", "dana@gmail.com")).toBe("Dana's Workspace");
    expect(deriveWorkspaceName("", "")).toBe("My Workspace");
  });

  it("forgot password is a real form: email and a request button, and it promises only what happens (the admin is asked)", () => {
    const html = renderToStaticMarkup(<ForgotPasswordPage />);
    expect(html).toContain("Reset your password");
    expect(html).toContain('type="email"');
    expect(html).toContain("Send request");
    expect(html).toContain("workspace admin will be asked");
    expect(html).toContain("Back to sign in");
    expect(html).not.toMatch(/reset link|we.ll email|sent you an email/i); // there is no email service, so never claim one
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

  it("administration shows pending password reset requests with the action to set a temporary password", async () => {
    await as("ADMIN");
    expect(await render(AdminPage())).not.toContain("Password reset requests"); // nothing pending, nothing shown
    await requestPasswordReset(DEMO_USERS.find((d) => d.role === "VIEWER")!.email);
    const html = await render(AdminPage());
    expect(html).toContain("Password reset requests");
    expect(html).toContain(DEMO_USERS.find((d) => d.role === "VIEWER")!.email);
    expect(html).toContain("Set temporary password");
    expect(html).toContain("LOOP cannot send email yet");
  });
});
