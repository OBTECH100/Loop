import bcrypt from "bcryptjs";
import { Channel, Role, type PrismaClient } from "@prisma/client";
import { feedbackHash } from "../src/lib/server-utils";

/** Demo-only credentials. They exist solely in the seeded demo workspace; never reuse them. */
export const DEMO_USERS = [
  { name: "Dana Admin", email: "admin@demo.loop.test", password: "Demo-Admin-2026", role: Role.ADMIN },
  { name: "Alex Analyst", email: "analyst@demo.loop.test", password: "Demo-Analyst-2026", role: Role.ANALYST },
  { name: "Vic Viewer", email: "viewer@demo.loop.test", password: "Demo-Viewer-2026", role: Role.VIEWER },
] as const;

export const DEMO_SLUG = "northwind-demo";

// [daysAgo, channel, customer, content]. Phase 2 expands this to 120+ classified records.
const SAMPLE: Array<[number, Channel, string, string]> = [
  [
    0,
    "SUPPORT_TICKET",
    "Brightside Dental",
    "We were charged twice for the March invoice and nobody has replied to our ticket in four days.",
  ],
  [0, "APP_STORE_REVIEW", "iOS user", "Love the new dashboard, but the app crashes every time I try to export a report to PDF."],
  [1, "NPS_SURVEY", "Harbor Logistics", "Setup took our team under an hour. The onboarding checklist was genuinely helpful."],
  [1, "COMMUNITY_POST", "forum: dev_marta", "Is there any way to bulk-edit tags? Doing it one by one for 300 records is painful."],
  [
    2,
    "SALES_CALL_NOTE",
    "Prospect: Orbit Media",
    "Prospect liked the reporting but needs SSO before they can sign. Asked twice about SAML.",
  ],
  [3, "SUPPORT_TICKET", "Kestrel Foods", "Search is slow once we pass about ten thousand records. Results take 8 to 10 seconds."],
  [4, "APP_STORE_REVIEW", "Android user", "Notifications are way too frequent. I turned them all off, which defeats the point."],
  [6, "NPS_SURVEY", "Lumen Studio", "Support resolved my billing question in minutes. Friendly and clear, thank you."],
  [8, "COMMUNITY_POST", "forum: sam_ops", "The CSV import silently skipped rows with commas in them. Took us a day to notice."],
  [10, "SUPPORT_TICKET", "Pinecrest Bank", "We need an audit log of who changed what. It is a compliance requirement for us."],
  [13, "SALES_CALL_NOTE", "Prospect: Tidewater Co", "Pricing page is confusing. Could not tell which plan includes API access."],
  [17, "APP_STORE_REVIEW", "iOS user", "Does what it says. Nothing special, nothing broken."],
];

export async function seedDemoWorkspace(prisma: PrismaClient, now = new Date()) {
  // Re-running resets the demo workspace to a known state (cascade removes its users and feedback).
  await prisma.workspace.deleteMany({ where: { slug: DEMO_SLUG } });
  const ws = await prisma.workspace.create({ data: { name: "Northwind (demo)", slug: DEMO_SLUG } });

  for (const u of DEMO_USERS) {
    await prisma.user.deleteMany({ where: { email: u.email } }); // in case it exists elsewhere
    await prisma.user.create({
      data: { name: u.name, email: u.email, role: u.role, workspaceId: ws.id, passwordHash: await bcrypt.hash(u.password, 10) },
    });
  }

  const rows = SAMPLE.map(([daysAgo, channel, customerLabel, content], i) => {
    const submittedAt = new Date(now.getTime() - daysAgo * 86_400_000);
    return {
      workspaceId: ws.id,
      content,
      channel,
      customerLabel,
      submittedAt,
      contentHash: feedbackHash(content, channel, customerLabel, submittedAt),
      status: (i % 4 === 0 ? "REVIEWED" : i % 7 === 0 ? "ACTIONED" : "NEW") as "NEW" | "REVIEWED" | "ACTIONED",
    };
  });
  await prisma.feedback.createMany({ data: rows });
  return { workspaceId: ws.id, feedbackCount: rows.length, users: DEMO_USERS.length };
}
