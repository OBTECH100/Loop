import { Channel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { feedbackHash } from "@/lib/server-utils";
import type { AuthContext } from "@/lib/session";

/**
 * SIMULATION ONLY. LOOP has no live connection to Zendesk, app stores, survey tools, a CRM or
 * forums. This generates plausible sample feedback per channel so the product can be explored.
 * Every simulated record's customer label ends in "(simulated)" so it can never be mistaken for real data.
 */
const SAMPLES: Record<Channel, { customers: string[]; texts: string[] }> = {
  SUPPORT_TICKET: {
    customers: ["Brightside Dental", "Kestrel Foods", "Pinecrest Bank", "Atlas Freight", "Moss & Co"],
    texts: [
      "I was charged twice this month and the refund request has been open for a week.",
      "Cannot reset my password. The email link says it has expired every time I click it.",
      "The CSV export times out for any report over a few thousand rows.",
      "Our team lost access after the plan change and nobody told us it would happen.",
      "Dashboard numbers do not match what we see in our own database. Which one is right?",
      "Support answered quickly and fixed the sync issue in one reply. Thank you.",
      "We need single sign-on before our security team will approve a wider rollout.",
    ],
  },
  APP_STORE_REVIEW: {
    customers: ["iOS user", "Android user", "iPad user", "Verified buyer"],
    texts: [
      "Great app, clean design, and it syncs perfectly across my devices.",
      "Crashes on launch since the last update. Please fix this.",
      "Too many notifications. I had to switch them all off.",
      "Face ID login is smooth, but the app is sluggish when the list gets long.",
      "Would give five stars if there was a dark mode.",
      "Subscription price jumped with no warning. Feels like a bait and switch.",
      "Does the job. Nothing special, nothing broken.",
    ],
  },
  NPS_SURVEY: {
    customers: ["Harbor Logistics", "Lumen Studio", "Northgate Clinic", "Fenwick Legal"],
    texts: [
      "Onboarding was straightforward and the team was up and running within a day.",
      "I would recommend it, but reporting could be more flexible.",
      "Hard to find features. The navigation changed and now I am always hunting for things.",
      "Reliable and fast. It has quietly become part of our daily routine.",
      "Too expensive for what we use. We are evaluating alternatives.",
      "Customer success has been outstanding. They actually listen.",
    ],
  },
  SALES_CALL_NOTE: {
    customers: ["Prospect: Orbit Media", "Prospect: Tidewater Co", "Prospect: Quill Health", "Prospect: Granite Labs"],
    texts: [
      "Prospect likes the analytics but asked twice about SAML SSO before they can sign.",
      "Pricing page is confusing. They could not tell which tier includes API access.",
      "Competitor offers a native Salesforce integration. This is their main objection.",
      "Strong interest in team permissions. Wants viewers who cannot edit anything.",
      "Concerned about data residency in the EU. Needs a written answer before the next call.",
      "Demo went well. Champion loved how quickly the dashboard loaded.",
    ],
  },
  COMMUNITY_POST: {
    customers: ["forum: dev_marta", "forum: sam_ops", "forum: priya_k", "forum: jon_builds"],
    texts: [
      "Is there a way to bulk-edit tags? Doing 300 records one at a time is painful.",
      "The API docs are missing an example for pagination. Took me an hour to figure out.",
      "Just migrated from a competitor. The import tool saved me days of work.",
      "Anyone else seeing slow search since last week? Results take close to ten seconds.",
      "Feature request: scheduled weekly summary emails for the whole team.",
      "The new mobile layout is a big improvement. Finally usable on my phone.",
    ],
  },
};

const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export function generateSimulatedFeedback(count: number, channel?: Channel, now = new Date()) {
  const channels = Object.values(Channel);
  return Array.from({ length: count }, (_, i) => {
    const ch = channel ?? channels[i % channels.length];
    const s = SAMPLES[ch];
    const submittedAt = new Date(now.getTime() - Math.floor(Math.random() * 30 * 86_400_000));
    return { channel: ch, content: pick(s.texts), customerLabel: `${pick(s.customers)} (simulated)`, submittedAt };
  });
}

export async function simulateFeedback(ctx: AuthContext, count: number, channel?: Channel) {
  const generated = generateSimulatedFeedback(count, channel);
  const rows = generated.map((g) => ({
    workspaceId: ctx.workspaceId,
    ...g,
    contentHash: feedbackHash(g.content, g.channel, g.customerLabel, g.submittedAt),
  }));
  // De-duplicate within the batch, then let the unique index skip anything already stored.
  const unique = Array.from(new Map(rows.map((r) => [r.contentHash, r])).values());
  const { count: created } = await prisma.feedback.createMany({ data: unique, skipDuplicates: true });
  return { requested: count, created, skipped: count - created, simulated: true as const };
}
