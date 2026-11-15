import { Channel, Sentiment } from "@prisma/client";

/**
 * Deterministic demo content. Texts are written by hand; dates, channels, customers and the mix are generated with a
 * seeded random number generator, so every run produces the same dataset (apart from "now"-relative dates).
 * Labels (sentiment, themes) are SEED DATA standing in for classification; they are not AI output.
 */
export type Profile = "steady" | "rising" | "falling" | "spike";
type S = "P" | "U" | "N"; // positive / neutral / negative
type Item = [text: string, sentiment: S, score: number, themes: string[]];

interface Group {
  area: string;
  profile: Profile;
  weight: number;
  channels: Channel[];
  items: Item[];
}

const SENT: Record<S, Sentiment> = { P: "POSITIVE", U: "NEUTRAL", N: "NEGATIVE" };

const GROUPS: Group[] = [
  {
    area: "Billing",
    profile: "spike",
    weight: 12,
    channels: ["SUPPORT_TICKET", "SUPPORT_TICKET", "NPS_SURVEY", "COMMUNITY_POST"],
    items: [
      ["We were charged twice for this month's invoice and the refund still hasn't arrived.", "N", -0.85, ["Billing issues"]],
      [
        "The invoice total doesn't match our plan and nobody can explain the extra line item.",
        "N",
        -0.7,
        ["Billing issues", "Pricing clarity"],
      ],
      ["Our card was charged after we cancelled. Please refund this immediately.", "N", -0.9, ["Billing issues"]],
      ["The billing portal logged me out three times while I tried to download an invoice.", "N", -0.55, ["Billing issues"]],
    ],
  },
  {
    area: "Support",
    profile: "steady",
    weight: 8,
    channels: ["SUPPORT_TICKET", "NPS_SURVEY", "COMMUNITY_POST"],
    items: [
      [
        "Waited five days for a reply to a critical ticket. We nearly lost a customer because of it.",
        "N",
        -0.85,
        ["Slow support response"],
      ],
      ["Support closed my ticket without solving anything and I had to open a new one.", "N", -0.7, ["Slow support response"]],
      ["First response took over 48 hours, which is too slow for a paid plan.", "N", -0.6, ["Slow support response"]],
    ],
  },
  {
    area: "Support",
    profile: "steady",
    weight: 9,
    channels: ["SUPPORT_TICKET", "NPS_SURVEY"],
    items: [
      ["Support fixed our sync issue in one reply. Fast, friendly and clear, thank you.", "P", 0.9, ["Helpful support"]],
      [
        "Our customer success manager walked the whole team through setup. Outstanding.",
        "P",
        0.9,
        ["Helpful support", "Onboarding experience"],
      ],
      ["Quick, knowledgeable answer from support. Resolved in minutes.", "P", 0.85, ["Helpful support"]],
    ],
  },
  {
    area: "Reports",
    profile: "rising",
    weight: 12,
    channels: ["APP_STORE_REVIEW", "SUPPORT_TICKET", "COMMUNITY_POST"],
    items: [
      ["Exporting a report to PDF crashes the app every single time on iOS.", "N", -0.8, ["Export problems", "Mobile app stability"]],
      ["The CSV export silently drops the last column. We only noticed after sending it to a client.", "N", -0.85, ["Export problems"]],
      ["Large exports time out after about a minute with no error message.", "N", -0.65, ["Export problems", "Performance"]],
      ["PDF export looks great, but the file name is always the same so downloads overwrite each other.", "N", -0.3, ["Export problems"]],
    ],
  },
  {
    area: "Search",
    profile: "rising",
    weight: 9,
    channels: ["SUPPORT_TICKET", "COMMUNITY_POST", "NPS_SURVEY"],
    items: [
      ["Search is painfully slow now that we have over ten thousand records.", "N", -0.75, ["Performance"]],
      ["The dashboard takes about eight seconds to load on Monday mornings.", "N", -0.65, ["Performance"]],
      ["Pages are noticeably faster since the last release. Nice work.", "P", 0.7, ["Performance"]],
    ],
  },
  {
    area: "Onboarding",
    profile: "steady",
    weight: 8,
    channels: ["NPS_SURVEY", "SUPPORT_TICKET", "APP_STORE_REVIEW"],
    items: [
      ["Setup took our team under an hour. The onboarding checklist was genuinely helpful.", "P", 0.85, ["Onboarding experience"]],
      ["The import wizard and sample data made it easy to see value on day one.", "P", 0.8, ["Onboarding experience"]],
      ["I got lost after signing up. Nothing told me what to do first.", "N", -0.5, ["Onboarding experience"]],
    ],
  },
  {
    area: "General",
    profile: "steady",
    weight: 10,
    channels: ["COMMUNITY_POST", "NPS_SURVEY", "SALES_CALL_NOTE"],
    items: [
      ["Is there any way to bulk-edit tags? Doing 300 records one at a time is painful.", "U", -0.1, ["Feature requests"]],
      ["Would love scheduled weekly summary emails for the whole team.", "U", 0.2, ["Feature requests"]],
      ["Please add a dark mode. I use the app late at night and the white background is harsh.", "U", 0, ["Feature requests"]],
      ["A public API for pulling feedback out would let us build our own dashboards.", "U", 0.1, ["Feature requests", "Integrations"]],
    ],
  },
  {
    area: "Security",
    profile: "rising",
    weight: 6,
    channels: ["SALES_CALL_NOTE", "SUPPORT_TICKET"],
    items: [
      [
        "Our security team needs SAML single sign-on before they will approve a wider rollout.",
        "U",
        -0.2,
        ["Enterprise security", "Feature requests"],
      ],
      ["We need an audit log of who changed what. It is a compliance requirement for us.", "U", -0.1, ["Enterprise security"]],
      ["Can you confirm data residency in the EU? It is a requirement in our contract.", "U", 0, ["Enterprise security"]],
    ],
  },
  {
    area: "Notifications",
    profile: "falling",
    weight: 6,
    channels: ["APP_STORE_REVIEW", "NPS_SURVEY"],
    items: [
      ["Notifications are way too frequent. I turned them all off, which defeats the point.", "N", -0.55, ["Notification overload"]],
      [
        "I get an email for every tiny change. Please add a daily digest option.",
        "N",
        -0.45,
        ["Notification overload", "Feature requests"],
      ],
    ],
  },
  {
    area: "Pricing",
    profile: "steady",
    weight: 7,
    channels: ["SALES_CALL_NOTE", "NPS_SURVEY", "COMMUNITY_POST"],
    items: [
      ["The pricing page is confusing. I could not tell which plan includes API access.", "N", -0.45, ["Pricing clarity"]],
      ["Too expensive for a small team. We are evaluating cheaper alternatives.", "N", -0.6, ["Pricing clarity"]],
      ["A price increase with no warning feels like a bait and switch.", "N", -0.8, ["Pricing clarity", "Billing issues"]],
    ],
  },
  {
    area: "Import",
    profile: "falling",
    weight: 5,
    channels: ["COMMUNITY_POST", "SUPPORT_TICKET"],
    items: [
      ["The CSV import silently skipped rows containing commas. It took us a day to notice.", "N", -0.85, ["Data import issues"]],
      ["Import fails on files over a few megabytes with only a generic error.", "N", -0.6, ["Data import issues"]],
    ],
  },
  {
    area: "Mobile",
    profile: "spike",
    weight: 9,
    channels: ["APP_STORE_REVIEW", "APP_STORE_REVIEW", "SUPPORT_TICKET"],
    items: [
      ["The app crashes on launch since the latest update. Please fix this.", "N", -0.9, ["Mobile app stability"]],
      ["It keeps logging me out every time I switch apps.", "N", -0.6, ["Mobile app stability"]],
      ["Face ID login is smooth and the app feels fast. Five stars.", "P", 0.85, ["Mobile app stability"]],
    ],
  },
  {
    area: "Dashboard",
    profile: "steady",
    weight: 7,
    channels: ["NPS_SURVEY", "APP_STORE_REVIEW", "COMMUNITY_POST"],
    items: [
      ["Love the new dashboard. I can see sentiment at a glance without digging.", "P", 0.85, ["Dashboard usability"]],
      ["The charts are clear and the filters do exactly what I expect.", "P", 0.75, ["Dashboard usability"]],
      ["The date filter is hard to find. It should be more visible.", "N", -0.3, ["Dashboard usability"]],
    ],
  },
  {
    area: "Integrations",
    profile: "rising",
    weight: 6,
    channels: ["SALES_CALL_NOTE", "COMMUNITY_POST", "SUPPORT_TICKET"],
    items: [
      ["A competitor offers a native Salesforce integration. This is our main objection.", "U", -0.3, ["Integrations"]],
      ["A Slack integration would save us a lot of copy-pasting.", "U", 0.1, ["Integrations", "Feature requests"]],
      ["The Zendesk sync worked flawlessly and saved us hours every week.", "P", 0.8, ["Integrations"]],
    ],
  },
  {
    area: "Reports",
    profile: "steady",
    weight: 4,
    channels: ["NPS_SURVEY", "SALES_CALL_NOTE"],
    items: [
      ["Reporting is good, but I would like to build custom views for each team.", "U", 0.2, ["Reporting flexibility"]],
      ["Can I compare two date ranges side by side in a report?", "U", 0, ["Reporting flexibility", "Feature requests"]],
    ],
  },
  {
    area: "General",
    profile: "steady",
    weight: 4,
    channels: ["APP_STORE_REVIEW", "NPS_SURVEY"],
    items: [
      ["Does what it says. Nothing special, nothing broken.", "U", 0.05, []],
      ["It works. No complaints, no wow moments either.", "U", 0, []],
      ["Fine for our needs so far.", "U", 0.1, []],
    ],
  },
];

const CUSTOMERS: Record<Channel, string[]> = {
  SUPPORT_TICKET: [
    "Brightside Dental",
    "Kestrel Foods",
    "Pinecrest Bank",
    "Atlas Freight",
    "Moss & Co",
    "Harbor Logistics",
    "Fenwick Legal",
    "Northgate Clinic",
    "Lumen Studio",
    "Quill Health",
  ],
  APP_STORE_REVIEW: ["iOS user", "Android user", "iPad user", "Verified buyer"],
  NPS_SURVEY: ["Harbor Logistics", "Lumen Studio", "Northgate Clinic", "Fenwick Legal", "Tidewater Co", "Granite Labs", "Orbit Media"],
  SALES_CALL_NOTE: [
    "Prospect: Orbit Media",
    "Prospect: Tidewater Co",
    "Prospect: Quill Health",
    "Prospect: Granite Labs",
    "Prospect: Redwood Retail",
  ],
  COMMUNITY_POST: ["forum: dev_marta", "forum: sam_ops", "forum: priya_k", "forum: jon_builds", "forum: lena_data", "forum: omar_pm"],
};

/** Small, fast, well-known seeded PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Relative chance of feedback `d` days ago (0 = today), over a 90-day window. */
const recency = (profile: Profile, d: number): number => {
  switch (profile) {
    case "rising":
      return 0.25 + (1 - d / 90) * 2.5;
    case "falling":
      return 0.25 + (d / 90) * 2.5;
    case "spike":
      return d <= 9 ? 3 : 0.35;
    default:
      return 1;
  }
};
const PEAK = 2.75;

export interface SeedRow {
  daysAgo: number;
  channel: Channel;
  customerLabel: string;
  content: string;
  sentiment: Sentiment;
  score: number;
  featureArea: string;
  themes: string[];
  status: "NEW" | "REVIEWED" | "ACTIONED";
}

export function generateRows(count: number, seed = 2026): SeedRow[] {
  const rand = rng(seed);
  const total = GROUPS.reduce((n, g) => n + g.weight, 0);
  const cursor = new Map<Group, number>();
  const rows: SeedRow[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < count; i++) {
    let pick = rand() * total;
    const group = GROUPS.find((g) => (pick -= g.weight) < 0) ?? GROUPS[0];
    const idx = cursor.get(group) ?? 0;
    cursor.set(group, idx + 1);
    const [content, s, score, themes] = group.items[idx % group.items.length];

    let day = 0;
    for (let tries = 0; tries < 50; tries++) {
      day = Math.floor(rand() * 90);
      if (rand() * PEAK <= recency(group.profile, day)) break;
    }
    const daysAgo = day + rand() * 0.45 + 0.05; // spreads items through the working day
    const channel = group.channels[Math.floor(rand() * group.channels.length)];
    let customerLabel = CUSTOMERS[channel][Math.floor(rand() * CUSTOMERS[channel].length)];
    // identical text from the same customer on the same day would be a duplicate: make it a different customer instead
    for (let n = 2; seen.has(`${content}|${channel}|${customerLabel}|${day}`); n++) customerLabel = `${CUSTOMERS[channel][0]} (${n})`;
    seen.add(`${content}|${channel}|${customerLabel}|${day}`);

    const jitter = Math.round((rand() - 0.5) * 0.1 * 100) / 100;
    const r = rand();
    const status =
      day > 45
        ? r < 0.6
          ? "ACTIONED"
          : r < 0.9
            ? "REVIEWED"
            : "NEW"
        : day > 15
          ? r < 0.3
            ? "NEW"
            : r < 0.75
              ? "REVIEWED"
              : "ACTIONED"
          : r < 0.7
            ? "NEW"
            : r < 0.95
              ? "REVIEWED"
              : "ACTIONED";
    rows.push({
      daysAgo,
      channel,
      customerLabel,
      content,
      sentiment: SENT[s],
      score: Math.max(-1, Math.min(1, Math.round((score + jitter) * 100) / 100)),
      featureArea: group.area,
      themes,
      status,
    });
  }
  return rows;
}
