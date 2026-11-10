import bcrypt from "bcryptjs";
import { Channel, ClassificationStatus, Role, Sentiment, type PrismaClient } from "@prisma/client";
import { feedbackHash } from "../src/lib/server-utils";
import { hashEmbed, MockEmbedder } from "../src/lib/ai/mock";
import { upsertEmbedding } from "../src/lib/vector";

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

/**
 * Seed-provided labels, in the same order as SAMPLE. These stand in for classification so the demo
 * dashboard has data on first run. They are NOT AI output; the AI release re-classifies on demand.
 */
const LABELS: Array<[Sentiment, number, string, string[]]> = [
  ["NEGATIVE", -0.8, "Billing", ["Billing issues", "Slow support response"]],
  ["NEGATIVE", -0.4, "Reports", ["Export problems"]],
  ["POSITIVE", 0.85, "Onboarding", ["Onboarding experience"]],
  ["NEUTRAL", -0.1, "Tagging", ["Feature requests"]],
  ["NEUTRAL", 0, "Security", ["Feature requests", "Enterprise security"]],
  ["NEGATIVE", -0.7, "Search", ["Performance"]],
  ["NEGATIVE", -0.5, "Notifications", ["Notification overload"]],
  ["POSITIVE", 0.9, "Support", ["Helpful support"]],
  ["NEGATIVE", -0.8, "Import", ["Data import issues"]],
  ["NEUTRAL", 0, "Security", ["Feature requests", "Enterprise security"]],
  ["NEGATIVE", -0.4, "Pricing", ["Pricing clarity"]],
  ["NEUTRAL", 0.05, "General", []],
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
      sentiment: LABELS[i][0],
      sentimentScore: LABELS[i][1],
      featureArea: LABELS[i][2],
      explanation: "Seed data label (not AI output).",
      classificationStatus: ClassificationStatus.CLASSIFIED,
      classifiedAt: submittedAt,
      status: (i % 4 === 0 ? "REVIEWED" : i % 7 === 0 ? "ACTIONED" : "NEW") as "NEW" | "REVIEWED" | "ACTIONED",
    };
  });
  await prisma.feedback.createMany({ data: rows });

  const themeNames = [...new Set(LABELS.flatMap((l) => l[3]))];
  await prisma.theme.createMany({ data: themeNames.map((name) => ({ workspaceId: ws.id, name })) });
  const [themes, stored] = await Promise.all([
    prisma.theme.findMany({ where: { workspaceId: ws.id }, select: { id: true, name: true } }),
    prisma.feedback.findMany({ where: { workspaceId: ws.id }, select: { id: true, contentHash: true } }),
  ]);
  const themeId = new Map(themes.map((t) => [t.name, t.id]));
  const feedbackId = new Map(stored.map((f) => [f.contentHash, f.id]));
  const links = rows.flatMap((r, i) =>
    LABELS[i][3].map((name) => ({
      workspaceId: ws.id,
      feedbackId: feedbackId.get(r.contentHash)!,
      themeId: themeId.get(name)!,
      confidence: 1,
    })),
  );
  await prisma.feedbackTheme.createMany({ data: links });

  // Embeddings via the offline hashing embedder (the documented development fallback), so Ask LOOP works on a fresh
  // demo with no API keys. They are tagged with the mock model name; if you switch to a live provider, run
  // "Generate missing embeddings" in Settings and Ask LOOP will use the live ones instead.
  const model = new MockEmbedder().model;
  for (const r of rows)
    await upsertEmbedding(prisma, { workspaceId: ws.id, feedbackId: feedbackId.get(r.contentHash)!, vector: hashEmbed(r.content), model });
  return {
    workspaceId: ws.id,
    feedbackCount: rows.length,
    users: DEMO_USERS.length,
    themeCount: themeNames.length,
    embeddingCount: rows.length,
  };
}
