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
import CustomersPage from "@/app/(dashboard)/customers/page";
import InsightsPage from "@/app/(dashboard)/insights/page";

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

const DAY = 86_400_000;
/** The dashboard's default period (last 30 UTC days including today), worked out here independently of the app code. */
function defaultPeriod(now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + DAY;
  return { start: new Date(end - 30 * DAY), end: new Date(end), prevStart: new Date(end - 60 * DAY) };
}
const demoWorkspaceId = async () => (await testPrisma.workspace.findFirstOrThrow({ where: { slug: "northwind-demo" } })).id;
async function expectedFigures(channel?: "NPS_SURVEY") {
  const { start, end } = defaultPeriod();
  const where = { workspaceId: await demoWorkspaceId(), submittedAt: { gte: start, lt: end }, ...(channel && { channel }) };
  const [total, pos, neg, neu] = await Promise.all([
    testPrisma.feedback.count({ where }),
    testPrisma.feedback.count({ where: { ...where, sentiment: "POSITIVE" } }),
    testPrisma.feedback.count({ where: { ...where, sentiment: "NEGATIVE" } }),
    testPrisma.feedback.count({ where: { ...where, sentiment: "NEUTRAL" } }),
  ]);
  const classified = pos + neg + neu;
  const pct = (n: number) => `${Math.round((n / classified) * 1000) / 10}%`;
  return { total, positive: pct(pos), negative: pct(neg) };
}
const kpi = (v: string | number) => new RegExp(`text-3xl[^>]*>${String(v).replace(/\./g, "\\.")}<`);

describe("dashboard page (server-rendered with real data)", () => {
  it("shows KPIs calculated from the seeded rows (expected values come from independent queries)", async () => {
    await as("VIEWER");
    const exp = await expectedFigures();
    expect(exp.total).toBeGreaterThan(50); // the demo data is large enough to be meaningful
    const html = await render(DashboardPage({ searchParams: {} }));
<<<<<<< HEAD
    expect(html).toMatch(kpi(exp.total));
    expect(html).toMatch(kpi(exp.negative));
    expect(html).toMatch(kpi(exp.positive));
    expect(html).toContain(`Feedback volume per day: ${exp.total} items over 30 days`);

    // top theme (by mentions in the period) appears in the chart's accessible label with the right count
    const { start, end } = defaultPeriod();
    const [top] = await testPrisma.$queryRaw<{ name: string; n: number }[]>`
      SELECT t.name, count(*)::int AS n FROM "FeedbackTheme" ft JOIN "Theme" t ON t.id = ft."themeId" JOIN "Feedback" f ON f.id = ft."feedbackId"
      WHERE ft."workspaceId" = ${await demoWorkspaceId()} AND f."submittedAt" >= ${start} AND f."submittedAt" < ${end}
      GROUP BY t.name ORDER BY n DESC, t.name ASC LIMIT 1`;
    expect(html).toContain(`${top.name} ${top.n}`);
=======
    expect(html).toMatch(/text-3xl[^>]*>12</); // total feedback
    expect(html).toMatch(/text-3xl[^>]*>50%</); // 6 of 12 classified are negative
    expect(html).toContain("Requiring review");
    expect(html).toMatch(/text-3xl[^>]*>8</); // 8 seeded rows still have status New
    expect(html).toContain("Feedback volume per day: 12 items over 30 days");
    expect(html).toContain("Feature requests 3"); // top theme in the chart's accessible label
    expect(html).toContain("Spike"); // 3 mentions, none in previous period
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
    expect(html).toContain("Trending issues");
    expect(html).toContain("Spike"); // the seed deliberately contains a billing spike
  });

  it("respects the channel filter", async () => {
    await as("ADMIN");
    const exp = await expectedFigures("NPS_SURVEY");
    expect(exp.total).toBeGreaterThan(0);
    const html = await render(DashboardPage({ searchParams: { channel: "NPS_SURVEY" } }));
    expect(html).toMatch(kpi(exp.total));
    expect(html).toContain(`Feedback volume per day: ${exp.total} items over 30 days`);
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

  it("applies search, theme and pagination from the URL (expected counts come from independent queries)", async () => {
    await as("ANALYST");
    const ws = await demoWorkspaceId();
    const plural = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
    const saml = await testPrisma.feedback.count({ where: { workspaceId: ws, content: { contains: "SAML", mode: "insensitive" } } });
    expect(saml).toBeGreaterThan(1);
    expect(await render(InboxPage({ searchParams: { q: "saml" } }))).toContain(plural(saml));
    const theme = await testPrisma.theme.findFirstOrThrow({ where: { workspaceId: ws, name: "Feature requests" } });
    const themed = await testPrisma.feedbackTheme.count({ where: { workspaceId: ws, themeId: theme.id } });
    expect(await render(InboxPage({ searchParams: { theme: theme.id } }))).toContain(plural(themed));
    const total = await testPrisma.feedback.count({ where: { workspaceId: ws } });
    const pages = Math.ceil(total / 20);
    const paged = await render(InboxPage({ searchParams: { page: "2" } }));
    expect(paged).toContain(`Page 2 of ${pages}`);
    expect(paged).toContain("Previous");
    expect(paged).toContain("Next");
    expect(await render(InboxPage({ searchParams: { page: String(pages + 5) } }))).toContain(`Page ${pages + 5} of ${pages}`); // out-of-range page degrades gracefully
  });

  it("shows the customer filter chip and an export link that carries the active filters", async () => {
    await as("ANALYST");
    const ws = await demoWorkspaceId();
    const expected = await testPrisma.feedback.count({
      where: { workspaceId: ws, customerLabel: { equals: "Brightside Dental", mode: "insensitive" } },
    });
    expect(expected).toBeGreaterThan(0);
    const html = await render(InboxPage({ searchParams: { customer: "Brightside Dental", sentiment: "NEGATIVE" } }));
    expect(html).toContain("Showing feedback from");
    expect(html).toContain("Brightside Dental");
    expect(html).toContain("Show everyone");
    expect(html).toMatch(/href="\/api\/feedback\/export\?[^"]*customer=Brightside\+Dental/);
    expect(html).toMatch(/href="\/api\/feedback\/export\?[^"]*sentiment=NEGATIVE/);
    expect(html).toMatch(/Export \d+ as CSV/);
    const plain = await render(InboxPage({ searchParams: {} }));
    expect(plain).not.toContain("Showing feedback from");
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

describe("customers page", () => {
  it("lists customers with health badges and links that open the inbox filtered to that customer", async () => {
    await as("VIEWER");
    const html = await render(CustomersPage({ searchParams: {} }));
    const distinct = (
      await testPrisma.$queryRaw<
        { n: number }[]
      >`SELECT count(DISTINCT lower(btrim("customerLabel")))::int AS n FROM "Feedback" WHERE "workspaceId" = ${await demoWorkspaceId()} AND "customerLabel" IS NOT NULL`
    )[0].n;
    expect(html).toMatch(new RegExp(`text-2xl[^>]*>${distinct}<`)); // the summary count comes from the database
    expect(html).toContain("/inbox?customer=Brightside%20Dental");
    expect(html).toContain("Generic label"); // "iOS user" and friends
    expect(html).toMatch(/title="[^"]*in the last 30 days[^"]*"/); // each health badge explains itself
  });

  it("an empty workspace gets an empty state; signed-out users are redirected", async () => {
    asUser(outsider.id);
    expect(await render(CustomersPage({ searchParams: {} }))).toContain("No customers yet");
    asUser(null);
    await expect(CustomersPage({ searchParams: {} })).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("insights", () => {
  /** Independent of the service: per-theme counts straight from SQL, then the documented rules and formula. */
  async function themeStats() {
    const ws = await demoWorkspaceId();
    return testPrisma.$queryRaw<{ name: string; cur: number; prev: number; neg: number }[]>`
      SELECT t.name,
        (count(*) FILTER (WHERE f."submittedAt" >= now() - interval '30 days'))::int AS cur,
        (count(*) FILTER (WHERE f."submittedAt" < now() - interval '30 days' AND f."submittedAt" >= now() - interval '60 days'))::int AS prev,
        (count(*) FILTER (WHERE f."submittedAt" >= now() - interval '30 days' AND f.sentiment = 'NEGATIVE'))::int AS neg
      FROM "FeedbackTheme" ft JOIN "Theme" t ON t.id = ft."themeId" JOIN "Feedback" f ON f.id = ft."feedbackId"
      WHERE ft."workspaceId" = ${ws} GROUP BY t.name`;
  }

  it("the dashboard shows an Insights card whose spike findings match the rule applied to the raw data", async () => {
    await as("VIEWER");
    const html = await render(DashboardPage({ searchParams: {} }));
    const spiking = (await themeStats()).filter((t) => t.cur >= 3 && (t.prev === 0 || t.cur >= 2 * t.prev)).map((t) => t.name);
    expect(spiking.length).toBeGreaterThan(0); // the seed is built to contain at least one spike
    expect(html).toContain("See all and what to fix first");
    expect(html).toContain('href="/insights"');
    const top3 = html.slice(html.indexOf(">Insights<"));
    expect(spiking.some((name) => top3.includes(`Spike in ${name}`) || top3.includes("also spiking"))).toBe(true);
  });

  it("the Insights page ranks themes by the documented formula and explains how", async () => {
    await as("VIEWER");
    const html = await render(InsightsPage({ searchParams: {} }));
    const ranked = (await themeStats())
      .filter((t) => t.neg > 0)
      .map((t) => ({
        name: t.name,
        score: Math.round(t.neg * (1 + Math.min(3, Math.max(0, t.cur - t.prev) / Math.max(1, t.prev))) * 10) / 10,
        neg: t.neg,
      }))
      .sort((a, b) => b.score - a.score || b.neg - a.neg || a.name.localeCompare(b.name));
    const first = html.slice(html.indexOf('aria-label="Priority 1"'), html.indexOf('aria-label="Priority 2"'));
    expect(first).toContain(ranked[0].name);
    expect(first).toContain(`>${ranked[0].score}<`);
    for (const label of [
      "What to fix first",
      "What we noticed",
      "How is this calculated?",
      "negative mentions × (1 + growth)",
      "No AI writes it",
    ])
      expect(html).toContain(label.replace("×", "×"));
  });

  it("the period links work, junk falls back to 30 days, and an empty workspace gets an explanation", async () => {
    await as("ANALYST");
    expect(await render(InsightsPage({ searchParams: { range: "7d" } }))).toMatch(/aria-current="page"[^>]*>7 days</);
    expect(await render(InsightsPage({ searchParams: { range: "banana" } }))).toMatch(/aria-current="page"[^>]*>30 days</);
    asUser(outsider.id);
    expect(await render(InsightsPage({ searchParams: {} }))).toContain("Not enough feedback to find patterns yet");
    asUser(null);
    await expect(InsightsPage({ searchParams: {} })).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("similar feedback on the detail page", () => {
  it("lists similar items from the same workspace with similarity, sentiment and links", async () => {
    await as("VIEWER");
    const ws = await demoWorkspaceId();
    const item = await testPrisma.feedback.findFirstOrThrow({
      where: { workspaceId: ws, content: { contains: "PDF" } },
      select: { id: true },
    });
    const html = await render(FeedbackDetailPage({ params: { id: item.id } }));
    expect(html).toContain("Similar feedback");
    expect(html).toMatch(/\d+% similar/);
    const links = [...html.matchAll(/href="\/inbox\/([a-z0-9]+)"/g)].map((m) => m[1]).filter((id) => id !== item.id);
    expect(links.length).toBeGreaterThan(0);
    const inWorkspace = await testPrisma.feedback.count({ where: { id: { in: links }, workspaceId: ws } });
    expect(inWorkspace).toBe(links.length); // every suggestion belongs to this workspace
  });

  it("tells you when an item is not indexed, with the right next step for your role", async () => {
    const ws = await demoWorkspaceId();
    const fresh = await testPrisma.feedback.create({
      data: {
        workspaceId: ws,
        content: "A brand new item that nobody has indexed yet",
        channel: "SUPPORT_TICKET",
        submittedAt: new Date(),
        contentHash: "fresh-unindexed-item",
      },
    });
    await as("ADMIN");
    expect(await render(FeedbackDetailPage({ params: { id: fresh.id } }))).toContain("Generate missing embeddings");
    await as("VIEWER");
    const viewerHtml = await render(FeedbackDetailPage({ params: { id: fresh.id } }));
    expect(viewerHtml).toContain("has not been indexed for similarity yet");
    expect(viewerHtml).toContain("An admin can index it from Settings");
  });
});

describe("reply drafter on the detail page", () => {
  it("appears for people who can edit feedback, and not for viewers", async () => {
    const ws = await demoWorkspaceId();
    const item = await testPrisma.feedback.findFirstOrThrow({ where: { workspaceId: ws }, select: { id: true } });
    for (const role of ["ANALYST", "ADMIN"] as const) {
      await as(role);
      const html = await render(FeedbackDetailPage({ params: { id: item.id } }));
      expect(html).toContain("Reply to this customer");
      expect(html).toContain("It never sends anything");
      expect(html).toContain("Draft a reply");
      expect(html).toContain("Friendly");
      expect(html).toContain("Formal");
    }
    await as("VIEWER");
    const viewerHtml = await render(FeedbackDetailPage({ params: { id: item.id } }));
    expect(viewerHtml).not.toContain("Reply to this customer");
    expect(viewerHtml).not.toContain("Draft a reply");
  });
});
