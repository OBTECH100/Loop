"use client";

import { useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHANNEL_LABEL } from "@/lib/labels";
import { SENTIMENT_COLORS } from "@/lib/chart-colors";
import type { Channel } from "@prisma/client";
import { channelLabel, sentimentLabel, sentimentOverTimeLabel, themeTrendLabel, themesLabel, volumeLabel, type SentimentData } from "@/components/analytics/chart-labels";

const GRID = "rgb(var(--c-line))";
const AXIS = { fontSize: 12, fill: "rgb(var(--c-ink-faint))" };
const BRAND = "rgb(var(--c-brand-600))";
const TIP = {
  borderRadius: 10,
  border: `1px solid ${GRID}`,
  fontSize: 13,
  background: "rgb(var(--c-card))",
  color: "rgb(var(--c-ink))",
  boxShadow: "0 8px 24px -8px rgba(16,24,40,0.25)",
};

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const useAnimate = () => !useReducedMotion();

export function VolumeChart({
  points,
  height = 260,
  linkDays = true,
}: {
  points: { date: string; count: number }[];
  height?: number;
  linkDays?: boolean;
}) {
  const router = useRouter();
  const animate = useAnimate();
  return (
    <div role="img" aria-label={volumeLabel({ points })}>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
          style={linkDays ? { cursor: "pointer" } : undefined}
          onClick={(e) => {
            const d = (e as { activeLabel?: string } | null)?.activeLabel;
            if (linkDays && d) router.push(`/inbox?from=${d}&to=${d}`);
          }}
        >
          <defs>
            <linearGradient id="vol" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0891B2" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#0891B2" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip
            labelFormatter={(l) => shortDate(String(l))}
            formatter={(v) => [String(v), "Feedback"]}
            contentStyle={TIP}
            cursor={{ stroke: BRAND, strokeOpacity: 0.25 }}
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke={BRAND}
            strokeWidth={2}
            fill="url(#vol)"
            isAnimationActive={animate}
            animationDuration={700}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
<<<<<<< HEAD
          <Area isAnimationActive={false} type="monotone" dataKey="count" stroke="#2456E5" strokeWidth={2} fill="url(#vol)" />
=======
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SentimentChart({ data, linkSlices = true }: { data: SentimentData; linkSlices?: boolean }) {
  const router = useRouter();
  const animate = useAnimate();
  const slices = [
    { key: "positive", name: "Positive", value: data.positive },
    { key: "neutral", name: "Neutral", value: data.neutral },
    { key: "negative", name: "Negative", value: data.negative },
    { key: "unclassified", name: "Not yet classified", value: data.unclassified },
  ] as const;
  const visible = slices.filter((s) => s.value > 0);
  const go = (key: string) => linkSlices && key !== "unclassified" && router.push(`/inbox?sentiment=${key.toUpperCase()}`);
  return (
<<<<<<< HEAD
    <div className="flex flex-col items-center gap-4">
=======
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-4">
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
      <div
        role="img"
        aria-label={sentimentLabel({ data })}
        className="relative h-[190px] w-[190px] shrink-0"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
<<<<<<< HEAD
              isAnimationActive={false}
              data={visible}
              dataKey="value"
              nameKey="name"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={2}
              stroke="none"
=======
              data={visible}
              dataKey="value"
              nameKey="name"
              innerRadius={60}
              outerRadius={88}
              paddingAngle={2}
              stroke="none"
              isAnimationActive={animate}
              animationDuration={700}
              onClick={(d) => go(String((d as unknown as { key: string }).key))}
              style={{ cursor: linkSlices ? "pointer" : "default" }}
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
            >
              {visible.map((s) => (
                <Cell key={s.key} fill={SENTIMENT_COLORS[s.key]} />
              ))}
            </Pie>
            <Tooltip formatter={(v, n) => [`${v} (${Math.round((Number(v) / data.total) * 100)}%)`, String(n)]} contentStyle={TIP} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-ink">{data.total.toLocaleString()}</span>
          <span className="text-xs text-ink-soft">items</span>
        </div>
      </div>
      <ul className="min-w-[10rem] flex-1 space-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => go(s.key)}
              disabled={!linkSlices || s.key === "unclassified"}
              className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-1 text-left enabled:hover:bg-surface-sunken"
            >
              <span className="flex items-center gap-2 text-ink-soft">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: SENTIMENT_COLORS[s.key] }} aria-hidden="true" />
                {s.name}
              </span>
              <span className="font-medium text-ink">
                {s.value.toLocaleString()}
                {data.total > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-ink-faint">{Math.round((s.value / data.total) * 100)}%</span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ThemesChart({ themes }: { themes: { id: string; name: string; count: number; negative: number }[] }) {
  const router = useRouter();
  const animate = useAnimate();
  const data = themes.map((t) => ({ id: t.id, name: t.name, negative: t.negative, other: t.count - t.negative }));
  return (
    <div role="img" aria-label={themesLabel({ themes })}>
      <ResponsiveContainer width="100%" height={Math.max(180, data.length * 38 + 30)}>
<<<<<<< HEAD
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: "#4A5873" }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#F6F7F9" }} contentStyle={{ borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 }} />
          <Bar isAnimationActive={false} dataKey="negative" name="Negative" stackId="a" fill={SENTIMENT_COLORS.negative} />
          <Bar isAnimationActive={false} dataKey="other" name="Other" stackId="a" fill="#2456E5" radius={[0, 4, 4, 0]} />
=======
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={10}>
          <CartesianGrid stroke={GRID} horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={140}
            tick={{ fontSize: 12, fill: "rgb(var(--c-ink-soft))" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip cursor={{ fill: "rgb(var(--c-sunken))" }} contentStyle={TIP} />
          <Bar
            dataKey="negative"
            name="Negative"
            stackId="a"
            fill={SENTIMENT_COLORS.negative}
            isAnimationActive={animate}
            style={{ cursor: "pointer" }}
            onClick={(d) => router.push(`/themes/${(d as unknown as { id: string }).id}`)}
          />
          <Bar
            dataKey="other"
            name="Other"
            stackId="a"
            fill={BRAND}
            radius={[0, 4, 4, 0]}
            isAnimationActive={animate}
            style={{ cursor: "pointer" }}
            onClick={(d) => router.push(`/themes/${(d as unknown as { id: string }).id}`)}
          />
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Daily volume split by sentiment (stacked), used on the Analytics page. */
export function SentimentOverTimeChart({ points }: { points: { date: string; positive: number; neutral: number; negative: number }[] }) {
  const animate = useAnimate();
  return (
    <div role="img" aria-label={sentimentOverTimeLabel()}>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip labelFormatter={(l) => shortDate(String(l))} contentStyle={TIP} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          {(["positive", "neutral", "negative"] as const).map((k) => (
            <Area
              key={k}
              type="monotone"
              dataKey={k}
              name={k[0]!.toUpperCase() + k.slice(1)}
              stackId="s"
              stroke={SENTIMENT_COLORS[k]}
              fill={SENTIMENT_COLORS[k]}
              fillOpacity={0.35}
              isAnimationActive={animate}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChannelChart({ channels }: { channels: { channel: Channel; count: number; negative: number }[] }) {
  const animate = useAnimate();
  const data = channels.map((c) => ({ name: CHANNEL_LABEL[c.channel], negative: c.negative, other: c.count - c.negative }));
  return (
    <div role="img" aria-label={channelLabel({ channels })}>
      <ResponsiveContainer width="100%" height={Math.max(180, data.length * 44 + 30)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={12}>
          <CartesianGrid stroke={GRID} horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={120}
            tick={{ fontSize: 12, fill: "rgb(var(--c-ink-soft))" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip cursor={{ fill: "rgb(var(--c-sunken))" }} contentStyle={TIP} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="negative" name="Negative" stackId="a" fill={SENTIMENT_COLORS.negative} isAnimationActive={animate} />
          <Bar dataKey="other" name="Other" stackId="a" fill={BRAND} radius={[0, 4, 4, 0]} isAnimationActive={animate} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ThemeTrendChart({ points }: { points: { date: string; count: number; negative: number }[] }) {
  const animate = useAnimate();
  return (
    <div role="img" aria-label={themeTrendLabel({ points })}>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid stroke={GRID} vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={false} minTickGap={32} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip labelFormatter={(l) => shortDate(String(l))} contentStyle={TIP} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
          <Line type="monotone" dataKey="count" name="Mentions" stroke={BRAND} strokeWidth={2} dot={false} isAnimationActive={animate} />
          <Line
            type="monotone"
            dataKey="negative"
            name="Negative"
            stroke={SENTIMENT_COLORS.negative}
            strokeWidth={2}
            dot={false}
            isAnimationActive={animate}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
