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

import { makeWorkspace, resetDb, testPrisma } from "../helpers/db";
import { DEMO_USERS, seedDemoWorkspace } from "../../prisma/seed-demo";
import DashboardPage from "@/app/(dashboard)/dashboard/page";
import InboxPage from "@/app/(dashboard)/inbox/page";
import FeedbackDetailPage from "@/app/(dashboard)/inbox/[id]/page";
import SettingsPage from "@/app/(dashboard)/settings/page";

const render = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(await page);
const as = async (role: "ADMIN" | "ANALYST" | "VIEWER") => {
  const u = await testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
  asUser(u.id);
};

let feedbackIdA: string;
let outsider: { id: string };

beforeAll(async () => {
  await resetDb();
  const seeded = await seedDemoWorkspace(testPrisma);
  feedbackIdA = (await testPrisma.feedback.findFirstOrThrow({ where: { workspaceId: seeded.workspaceId, content: { contains: "SAML" } } }))
    .id;
  outsider = (await makeWorkspace("Globex")).admin; // empty workspace
});

describe("dashboard page (server-rendered with real data)", () => {
  it("shows KPIs calculated from the seeded rows", async () => {
    await as("VIEWER");
    const html = await render(DashboardPage({ searchParams: {} }));
    expect(html).toMatch(/text-3xl[^>]*>12</); // total feedback
    expect(html).toMatch(/text-3xl[^>]*>50%</); // 6 of 12 classified are negative
    expect(html).toContain("Requiring review");
    expect(html).toMatch(/text-3xl[^>]*>8</); // 8 seeded rows still have status New
    expect(html).toContain("Feedback volume per day: 12 items over 30 days");
    expect(html).toContain("Feature requests 3"); // top theme in the chart's accessible label
    expect(html).toContain("Spike"); // 3 mentions, none in previous period
    expect(html).toContain("Trending issues");
  });

  it("respects the channel filter", async () => {
    await as("ADMIN");
    const html = await render(DashboardPage({ searchParams: { channel: "NPS_SURVEY" } }));
    expect(html).toMatch(/text-3xl[^>]*>2</); // two NPS rows in the seed
  });

  it("explains invalid filters instead of crashing", async () => {
    await as("ADMIN");
    const html = await render(DashboardPage({ searchParams: { from: "2026-03-01" } }));
    expect(html).toContain("Provide both from and to");
    expect(html).toContain("Showing the last 30 days instead");
  });

  it("an empty workspace gets an empty state and dashes, never fabricated numbers, and none of another workspace's data", async () => {
    asUser(outsider.id);
    const html = await render(DashboardPage({ searchParams: {} }));
    expect(html).toContain("No feedback in this period");
    expect(html).toMatch(/text-3xl[^>]*>—</);
    expect(html).not.toContain("charged twice");
  });

  it("redirects signed-out visitors to /login", async () => {
    asUser(null);
    await expect(DashboardPage({ searchParams: {} })).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("inbox page", () => {
  it("analysts see write controls; viewers see the same data read-only", async () => {
    await as("ANALYST");
    const a = await render(InboxPage({ searchParams: {} }));
    expect(a).toContain("Import CSV");
    expect(a).toContain("Simulate channels");
    expect(a).toContain("Select all on this page");
    expect(a).toContain("charged twice");
    await as("VIEWER");
    const v = await render(InboxPage({ searchParams: {} }));
    expect(v).toContain("Read-only access");
    expect(v).not.toContain("Import CSV");
    expect(v).not.toContain("Select feedback");
    expect(v).not.toContain("Delete feedback");
    expect(v).toContain("charged twice");
  });

  it("applies search, theme and pagination from the URL", async () => {
    await as("ANALYST");
    expect(await render(InboxPage({ searchParams: { q: "saml" } }))).toContain("1 item");
    const theme = await testPrisma.theme.findFirstOrThrow({ where: { name: "Feature requests" } });
    expect(await render(InboxPage({ searchParams: { theme: theme.id } }))).toContain("3 items");
    const paged = await render(InboxPage({ searchParams: { page: "2" } }));
    expect(paged).toContain("Page 2 of 1"); // out-of-range page degrades gracefully
  });

  it("ignores junk filters, and shows nothing from another workspace", async () => {
    await as("ANALYST");
    expect(await render(InboxPage({ searchParams: { channel: "FAX", page: "-3" } }))).toContain("Some filters were not valid");
    asUser(outsider.id);
    const html = await render(InboxPage({ searchParams: {} }));
    expect(html).toContain("No feedback yet");
    expect(html).not.toContain("charged twice");
  });
});

describe("feedback detail page", () => {
  it("shows the record with its classification and themes", async () => {
    await as("VIEWER");
    const html = await render(FeedbackDetailPage({ params: { id: feedbackIdA } }));
    expect(html).toContain("SAML");
    expect(html).toContain("Enterprise security");
    expect(html).toContain("Security");
  });
  it("returns not-found for another workspace's record id, and for garbage ids", async () => {
    asUser(outsider.id);
    await expect(FeedbackDetailPage({ params: { id: feedbackIdA } })).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(FeedbackDetailPage({ params: { id: "nope" } })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("settings page", () => {
  it("only admins see team management", async () => {
    await as("ADMIN");
    const adminSettings = await render(SettingsPage());
    expect(adminSettings).toContain("Open Administration");
    expect(adminSettings).toContain("Change password");
    await as("ANALYST");
    const a = await render(SettingsPage());
    expect(a).not.toContain("Open Administration");
    expect(a).toContain("Only admins can change this");
  });
});
