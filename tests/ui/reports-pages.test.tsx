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
import { reportInputSchema } from "@/lib/validations/analytics";
import { generateReport } from "@/services/report.service";
import ReportsPage from "@/app/(dashboard)/reports/page";
import ReportPage from "@/app/(dashboard)/reports/[id]/page";
import type { AuthContext } from "@/lib/session";

const render = async (page: Promise<React.ReactElement>) => renderToStaticMarkup(await page);
const userByRole = (role: "ADMIN" | "ANALYST" | "VIEWER") =>
  testPrisma.user.findUniqueOrThrow({ where: { email: DEMO_USERS.find((d) => d.role === role)!.email } });
const as = async (role: "ADMIN" | "ANALYST" | "VIEWER") => asUser((await userByRole(role)).id);

let reportId: string;
let outsider: { id: string };

beforeAll(async () => {
  await resetDb();
  const seeded = await seedDemoWorkspace(testPrisma);
  const analyst = await userByRole("ANALYST");
  const ctx: AuthContext = {
    userId: analyst.id,
    workspaceId: seeded.workspaceId,
    role: "ANALYST",
    name: analyst.name,
    email: analyst.email,
  };
  reportId = (await generateReport(ctx, reportInputSchema.parse({ title: "Spring review" }))).id;
  outsider = (await makeWorkspace("Globex")).admin;
});

describe("reports list page", () => {
  it("analysts see the generate form and the saved report; viewers see the report but no form", async () => {
    await as("ANALYST");
    const a = await render(ReportsPage({ searchParams: {} }));
    expect(a).toContain("Generate report");
    expect(a).toContain("Spring review");
    expect(a).toContain(`/reports/${reportId}`);
    expect(a).toMatch(/\d+ items/);
    expect(a).toContain("Demo AI");
    await as("VIEWER");
    const v = await render(ReportsPage({ searchParams: {} }));
    expect(v).toContain("Spring review");
    expect(v).not.toContain("Generate report");
  });

  it("another workspace sees an empty state, not these reports; signed-out users are redirected", async () => {
    asUser(outsider.id);
    const html = await render(ReportsPage({ searchParams: {} }));
    expect(html).toContain("No reports yet");
    expect(html).not.toContain("Spring review");
    asUser(null);
    await expect(ReportsPage({ searchParams: {} })).rejects.toThrow("NEXT_REDIRECT:/login");
  });
});

describe("report detail page", () => {
  it("shows all ten sections in order, verbatim quotations, the demo-AI note, and PDF/print actions", async () => {
    await as("VIEWER");
    const html = await render(ReportPage({ params: { id: reportId } }));
    const titles = [
      "1. Executive summary",
      "2. Feedback volume",
      "3. Major themes",
      "4. Sentiment distribution",
      "5. Sentiment changes",
      "6. Important complaints",
      "7. Positive feedback",
      "8. Representative customer quotations",
      "9. Emerging trends",
      "10. Recommended actions",
    ];
    let last = -1;
    for (const t of titles) {
      const at = html.indexOf(t);
      expect(at, t).toBeGreaterThan(last);
      last = at;
    }
    expect(html).toContain(`/api/reports/${reportId}/export`);
    expect(html).toContain("Download PDF");
    expect(html).toContain("Demo AI");
    expect(html).toContain("Copied word for word");
    // every printed quotation is a real record of this workspace, word for word
    const quoted = [...html.matchAll(/<blockquote[^>]*>“([^<]+)”<\/blockquote>/g)].map((m) =>
      m[1]
        .replace(/&#x27;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&"),
    );
    expect(quoted.length).toBeGreaterThan(2);
    for (const q of quoted) expect(await testPrisma.feedback.count({ where: { content: q } }), q).toBeGreaterThan(0);
  });

  it("is not found for another workspace's report, an unknown id, or garbage", async () => {
    asUser(outsider.id);
    await expect(ReportPage({ params: { id: reportId } })).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(ReportPage({ params: { id: "nope" } })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
