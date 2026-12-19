import type { Channel } from "@prisma/client";
import { CHANNEL_LABEL } from "@/lib/labels";

/**
 * The plain-words summary of each chart (read by screen readers). Kept apart from the charts themselves so the page can show it
 * immediately, before the large charting library has loaded, and so the real chart and its placeholder always say the same thing.
 */
export type SentimentData = { positive: number; neutral: number; negative: number; unclassified: number; total: number };

const sum = (points: { count: number }[]) => points.reduce((n, p) => n + p.count, 0);

export const volumeLabel = ({ points }: { points: { date: string; count: number }[] }) => `Feedback volume per day: ${sum(points)} items over ${points.length} days`;

export const sentimentLabel = ({ data }: { data: SentimentData }) =>
  `Sentiment: ${[
    ["Positive", data.positive],
    ["Neutral", data.neutral],
    ["Negative", data.negative],
    ["Not yet classified", data.unclassified],
  ]
    .map(([name, value]) => `${name} ${value}`)
    .join(", ")}`;

export const themesLabel = ({ themes }: { themes: { name: string; count: number }[] }) => `Top themes: ${themes.map((t) => `${t.name} ${t.count}`).join(", ")}`;

export const sentimentOverTimeLabel = () => "Daily feedback split by sentiment";

export const channelLabel = ({ channels }: { channels: { channel: Channel; count: number }[] }) =>
  `Feedback by channel: ${channels.map((c) => `${CHANNEL_LABEL[c.channel]} ${c.count}`).join(", ")}`;

export const themeTrendLabel = ({ points }: { points: { date: string; count: number }[] }) => `Theme mentions per day: ${sum(points)} over ${points.length} days`;
