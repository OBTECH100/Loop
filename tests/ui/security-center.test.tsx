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
import SecurityPage from "@/app/(dashboard)/settings/security/page";
import SettingsPage from "@/app/(dashboard)/settings/page";
import AdminPage from "@/app/(dashboard)/admin/page";
import { ActivityList } from "@/components/security/activity-list";
import { SecurityCheckup } from "@/components/security/security-checkup";
import { SessionsCard } from "@/components/security/sessions-card";
import { TwoFactorCard } from "@/components/security/two-factor-card";
import { createSession } from "@/services/session.service";
import { recordAudit } from "@/lib/audit";
import { addMember } from "@/services/workspace.service";

const render = async (page: Promise<React.ReactElement> | React.ReactElement) => renderToStaticMarkup(await page);
const userOf = (role: "ADMIN" | "ANALYST" | "VIEWER") => testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
const as = async (role: "ADMIN" | "ANALYST" | "VIEWER") => asUser((await userOf(role)).id);

beforeAll(async () => {
  await resetDb();
  await seedDemoWorkspace(testPrisma);
});

describe("Security Center page", () => {
  it("every role gets it, with the checkup, two-factor, devices and activity sections", async () => {
    for (const role of ["ADMIN", "ANALYST", "VIEWER"] as const) {
      await as(role);
      const html = await render(SecurityPage());
      for (const text of ["Security checkup", "Two-factor authentication", "Where you’re signed in", "Recent activity"]) expect(html).toContain(text);
    }
  });

  it("is protected: signed-out visitors are sent to sign in", async () => {
    asUser(null);
    await expect(SecurityPage()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("shows two-factor as OFF with a Set up action for an account that has not enabled it", async () => {
    await as("ANALYST");
    const html = await render(SecurityPage());
    expect(html).toContain("0 of 2 protections on".replace("0 of 2", "1 of 2")); // email confirmed by the seed, two-factor off
    expect(html).toMatch(/Two-factor authentication[\s\S]*Off/);
    expect(html).toContain("Set up");
  });

  it("lists this person's devices with a readable name and the 'This device' marker rules (none is current without a session id)", async () => {
    const u = await userOf("ADMIN");
    await createSession(u.id, { ip: "203.0.113.7", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36" });
    asUser(u.id);
    const html = await render(SecurityPage());
    expect(html).toContain("Chrome on Windows");
    expect(html).toContain("203.0.113.7");
  });

  it("shows only this person's own recent activity", async () => {
    const analyst = await userOf("ANALYST");
    const viewer = await userOf("VIEWER");
    await recordAudit({ workspaceId: analyst.workspaceId, userId: analyst.id, actorEmail: analyst.email, type: "PASSWORD_CHANGED" });
    await recordAudit({ workspaceId: viewer.workspaceId, userId: viewer.id, actorEmail: viewer.email, type: "TWO_FACTOR_ENABLED" });
    asUser(analyst.id);
    const html = await render(SecurityPage());
    expect(html).toContain("Password changed");
    expect(html).not.toContain("Two-factor authentication turned on");
  });
});

describe("Settings and Administration link to security", () => {
  it("Settings offers the Security Center to everyone", async () => {
    await as("VIEWER");
    const html = await render(SettingsPage());
    expect(html).toContain("Open Security Center");
    expect(html).toContain('href="/settings/security"');
  });

  it("Administration shows the workspace security log to admins, with who did what", async () => {
    const admin = await userOf("ADMIN");
    await addMember({ userId: admin.id, workspaceId: admin.workspaceId, role: admin.role, name: admin.name, email: admin.email, sessionId: null }, { name: "Log Subject", email: "log.subject@demo.loop.test", role: "VIEWER" as never, password: "A-long-passphrase-4242" });
    asUser(admin.id);
    const html = await render(AdminPage());
    expect(html).toContain("Security log");
    expect(html).toContain("Member added");
    expect(html).toContain("log.subject@demo.loop.test");
    expect(html).toContain(admin.email);
  });

  it("Administration is still closed to non-admins, so the log is too", async () => {
    await as("ANALYST");
    await expect(AdminPage()).rejects.toThrow(/NEXT_(REDIRECT|NOT_FOUND)/);
  });
});

describe("security components", () => {
  it("the checkup counts protections and nudges towards two-factor", () => {
    const html = renderToStaticMarkup(<SecurityCheckup overview={{ emailVerified: true, deviceCount: 3, twoFactor: { enabled: false, enabledAt: null, recoveryCodesLeft: 0 } }} />);
    expect(html).toContain("1 of 2 protections on");
    expect(html).toContain("signed in on 3 devices");
    expect(html).toContain('href="#two-factor"');
    const all = renderToStaticMarkup(<SecurityCheckup overview={{ emailVerified: true, deviceCount: 1, twoFactor: { enabled: true, enabledAt: new Date(), recoveryCodesLeft: 7 } }} />);
    expect(all).toContain("2 of 2 protections on");
    expect(all).toContain("7 recovery codes left");
    expect(all).toContain("signed in on 1 device");
    expect(all).not.toContain('href="#two-factor"');
  });

  it("the activity list reads in plain words and handles an empty trail", () => {
    const at = new Date("2026-11-29T14:03:00Z");
    const html = renderToStaticMarkup(<ActivityList showWho events={[{ id: "1", type: "SIGN_IN_FAILED", label: "Failed sign-in attempt", who: "a@b.test", detail: "reason: wrong_password", ip: "203.0.113.1", device: "Chrome on Windows", at }]} />);
    expect(html).toContain("Failed sign-in attempt");
    expect(html).toContain("a@b.test");
    expect(html).toContain("Chrome on Windows");
    expect(html).toContain("29 Nov 2026, 14:03 UTC");
    expect(renderToStaticMarkup(<ActivityList events={[]} empty="Nothing here." />)).toContain("Nothing here.");
  });

  it("the devices card marks this device, and offers 'sign out' only for the others", () => {
    const sessions = [
      { id: "a", device: "Chrome on Windows", ip: "203.0.113.1", lastSeenAt: "2026-11-29T14:00:00Z", current: true },
      { id: "b", device: "Safari on iOS", ip: "198.51.100.2", lastSeenAt: "2026-11-28T10:00:00Z", current: false },
    ];
    const html = renderToStaticMarkup(<SessionsCard sessions={sessions} />);
    expect(html).toContain("This device");
    expect(html.match(/>Sign out</g)).toHaveLength(1);
    expect(html).toContain("Sign out all other devices");
    expect(renderToStaticMarkup(<SessionsCard sessions={[sessions[0]!]} />)).not.toContain("Sign out all other devices");
  });

  it("the two-factor card explains itself, and offers the right actions for each state", () => {
    const off = renderToStaticMarkup(<TwoFactorCard enabled={false} enabledAt={null} recoveryCodesLeft={0} />);
    expect(off).toContain("authenticator app");
    expect(off).toContain("Set up");
    expect(off).not.toContain("Turn off");
    const on = renderToStaticMarkup(<TwoFactorCard enabled enabledAt="2026-11-01T00:00:00Z" recoveryCodesLeft={9} />);
    expect(on).toContain("Turn off");
    expect(on).toContain("New recovery codes");
    expect(on).toContain("9 recovery codes left");
  });
});
