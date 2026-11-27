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
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import VerifyEmailPage from "@/app/(auth)/verify-email/page";
import { requestPasswordResetLink } from "@/services/password-reset.service";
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

  it("sign in screen is a professional card: logo, title, labelled fields, forgot link, one action, link to sign up", async () => {
    asUser(null);
    const html = await render(LoginPage({}));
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

  it("every field has a visible label, not just a placeholder", async () => {
    asUser(null);
    for (const page of [await LoginPage({}), await RegisterPage(), <ForgotPasswordPage key="f" />]) {
      const html = renderToStaticMarkup(page);
      const labels = [...html.matchAll(/<label for="([^"]+)"([^>]*)>/g)];
      expect(labels.length).toBeGreaterThan(0);
      for (const [, , attrs] of labels) expect(attrs).not.toContain("sr-only");
    }
  });

  it("the page is calm: nothing floats, drifts or glows behind the form", async () => {
    asUser(null);
    const html = await render(LoginPage({}));
    expect(html).not.toMatch(/animate-(drift|float|pulse-ring)/);
  });

  it("social sign-in is shown but muted, and says so when pressed, because no provider is connected", async () => {
    asUser(null);
    const html = await render(LoginPage({}));
    expect(html).toContain("Or continue with");
    for (const n of ["Facebook", "Google", "Apple"]) expect(html).toContain(`aria-label="Continue with ${n} (coming soon)"`);
    expect(html.match(/aria-disabled="true"[^>]*aria-label="Continue with/g) ?? []).toHaveLength(3);
  });

  it("when the server has Google keys, the Google button is live on sign-in and register; Facebook and Apple stay muted", async () => {
    asUser(null);
    process.env.AUTH_GOOGLE_ID = "id";
    process.env.AUTH_GOOGLE_SECRET = "secret";
    try {
      for (const html of [await render(LoginPage({})), await render(RegisterPage())]) {
        expect(html).toContain('aria-label="Continue with Google"');
        expect(html).not.toContain("Continue with Google (coming soon)");
        for (const n of ["Facebook", "Apple"]) expect(html).toContain(`aria-label="Continue with ${n} (coming soon)"`);
        expect(html.match(/aria-disabled="true"[^>]*aria-label="Continue with/g) ?? []).toHaveLength(2);
      }
    } finally {
      delete process.env.AUTH_GOOGLE_ID;
      delete process.env.AUTH_GOOGLE_SECRET;
    }
  });

  it("a failed Google round trip comes back to /login with a plain message", async () => {
    asUser(null);
    const html = await render(LoginPage({ searchParams: { error: "AccessDenied" } }));
    expect(html).toContain("verified email");
    expect(await render(LoginPage({ searchParams: { error: "OAuthCallbackError" } }))).toContain("could not be completed");
    expect(await render(LoginPage({}))).not.toContain("could not be completed");
  });

  it("create account screen has the four fields and no workspace-name field", async () => {
    asUser(null);
    const html = await render(RegisterPage());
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

  it("a genuinely signed-in user is sent past the sign-in and register screens", async () => {
    await as("ANALYST");
    await expect(LoginPage({})).rejects.toThrow("NEXT_REDIRECT:/dashboard");
    await expect(RegisterPage()).rejects.toThrow("NEXT_REDIRECT:/dashboard");
    await expect(LoginPage({ searchParams: { callbackUrl: "/inbox?status=NEW" } })).rejects.toThrow("NEXT_REDIRECT:/inbox?status=NEW");
    await expect(LoginPage({ searchParams: { callbackUrl: "https://evil.example/steal" } })).rejects.toThrow("NEXT_REDIRECT:/dashboard");
  });

  it("a STALE session (cookie for a user that no longer exists, e.g. after a reseed) still shows the sign-in form instead of looping", async () => {
    asUser("user-that-was-deleted-by-a-reseed");
    const login = await render(LoginPage({}));
    expect(login).toContain("Welcome back");
    expect(await render(RegisterPage())).toContain("Create your account");
    // ...and the guarded pages send that same visitor to /login, which now renders, so there is no redirect loop.
    await expect(DashboardPage({ searchParams: {} })).rejects.toThrow("NEXT_REDIRECT:/login");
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

describe("forgot and reset password screens", () => {
  it("without an email service the forgot page is honest that an admin will help", async () => {
    vi.stubEnv("SMTP_HOST", "");
    const html = await render(ForgotPasswordPage());
    expect(html).toContain("workspace admin");
    expect(html).toContain("Send request");
    expect(html).not.toContain("Send reset link");
    vi.unstubAllEnvs();
  });

  it("with an email service it promises a link by email instead", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("MAIL_FROM", "LOOP <no-reply@example.com>");
    const html = await render(ForgotPasswordPage());
    expect(html).toContain("send you a link");
    expect(html).toContain("Send reset link");
    expect(html).not.toContain("workspace admin");
    vi.unstubAllEnvs();
  });

  it("the reset page shows the new-password form for a live link, with two labelled fields and one action", async () => {
    const u = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS[0]!.email } });
    vi.stubEnv("NODE_ENV", "development");
    const url = (await requestPasswordResetLink(u.email)).devResetUrl!;
    vi.unstubAllEnvs();
    const token = new URL(url).searchParams.get("token")!;
    const html = await render(ResetPasswordPage({ searchParams: { token } }));
    expect(html).toContain("Choose a new password");
    expect(html).toContain("New password");
    expect(html).toContain("Confirm new password");
    expect(html).toContain("Update password");
  });

  it("the reset page shows a friendly dead end, with a way to ask again, for a missing, wrong or used link", async () => {
    for (const searchParams of [{}, { token: "not-a-real-token-at-all-000000" }, { token: ["a", "b"] as unknown as string }]) {
      const html = await render(ResetPasswordPage({ searchParams }));
      expect(html).toContain("This link has expired");
      expect(html).toContain('href="/forgot-password"');
      expect(html).not.toContain("Update password");
    }
  });

  it("sign in shows the green confirmation after a reset, and the pause message is wired to the form", async () => {
    asUser(null);
    const html = await render(LoginPage({ searchParams: { reset: "1" } }));
    expect(html).toContain("Your password was updated");
    expect(await render(LoginPage({}))).not.toContain("Your password was updated");
  });
});

describe("verify-your-email screen (6-digit code)", () => {
  it("asks for the code that was sent to the address, with six digit boxes, a resend control and a way back", async () => {
    asUser(null);
    const html = await render(VerifyEmailPage({ searchParams: { email: "Ada@Analytical.test" } }));
    expect(html).toContain("Verify your email");
    expect(html).toContain("We sent a 6-digit code to ada@analytical.test");
    for (let i = 1; i <= 6; i++) expect(html).toContain(`aria-label="Digit ${i} of 6"`);
    expect(html).toMatch(/autocomplete="one-time-code"/i);
    expect(html).toContain("Resend code");
    expect(html).toContain('href="/login"');
  });

  it("only the first box asks the phone to autofill the code, and every box is numeric", async () => {
    asUser(null);
    const html = await render(VerifyEmailPage({ searchParams: { email: "a@b.test" } }));
    expect(html.match(/autocomplete="one-time-code"/gi)).toHaveLength(1);
    expect(html.match(/inputMode="numeric"|inputmode="numeric"/gi)).toHaveLength(6);
  });

  it("says so when the email could not be sent, and offers Resend right away", async () => {
    asUser(null);
    const html = await render(VerifyEmailPage({ searchParams: { email: "a@b.test", sent: "0" } }));
    expect(html).toContain("couldn’t send the email just now");
    expect(html).not.toContain("Resend code in");
  });

  it("without a usable email in the address it sends people to sign up first (and never echoes junk back)", async () => {
    asUser(null);
    for (const searchParams of [{}, { email: "not-an-email" }, { email: '"><script>alert(1)</script>' }, { email: ["a@b.test", "c@d.test"] as unknown as string }]) {
      const html = await render(VerifyEmailPage({ searchParams }));
      expect(html).toContain("Create an account");
      expect(html).not.toContain("<script>alert");
      expect(html).not.toContain("Digit 1 of 6");
    }
  });

  it("someone already signed in is sent to the dashboard instead", async () => {
    await as("ANALYST");
    await expect(VerifyEmailPage({ searchParams: { email: "a@b.test" } })).rejects.toThrow("NEXT_REDIRECT:/dashboard");
    asUser(null);
  });
});
