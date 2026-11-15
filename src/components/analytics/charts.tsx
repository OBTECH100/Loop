"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const GRID = "#E2E6EE";
const AXIS = { fontSize: 12, fill: "#76829B" };
export const SENTIMENT_COLORS = { positive: "#2F8F5B", neutral: "#D9962B", negative: "#C94040", unclassified: "#B7BFCF" } as const;

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function VolumeChart({ points }: { points: { date: string; count: number }[] }) {
  const total = points.reduce((n, p) => n + p.count, 0);
  return (
    <div role="img" aria-label={`Feedback volume per day: ${total} items over ${points.length} days`}>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id="vol" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2456E5" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#2456E5" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={28} />
          <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
          <Tooltip
            labelFormatter={(l) => shortDate(String(l))}
            formatter={(v) => [String(v), "Feedback"]}
            contentStyle={{ borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 }}
          />
          <Area isAnimationActive={false} type="monotone" dataKey="count" stroke="#2456E5" strokeWidth={2} fill="url(#vol)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SentimentChart({
  data,
}: {
  data: { positive: number; neutral: number; negative: number; unclassified: number; total: number };
}) {
  const slices = [
    { key: "positive", name: "Positive", value: data.positive },
    { key: "neutral", name: "Neutral", value: data.neutral },
    { key: "negative", name: "Negative", value: data.negative },
    { key: "unclassified", name: "Not yet classified", value: data.unclassified },
  ] as const;
  const visible = slices.filter((s) => s.value > 0);
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        role="img"
        aria-label={`Sentiment: ${slices.map((s) => `${s.name} ${s.value}`).join(", ")}`}
        className="h-[190px] w-[190px] shrink-0"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              isAnimationActive={false}
              data={visible}
              dataKey="value"
              nameKey="name"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={2}
              stroke="none"
            >
              {visible.map((s) => (
                <Cell key={s.key} fill={SENTIMENT_COLORS[s.key]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v, n) => [`${v} (${Math.round((Number(v) / data.total) * 100)}%)`, String(n)]}
              contentStyle={{ borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-ink-soft">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: SENTIMENT_COLORS[s.key] }} aria-hidden="true" />
              {s.name}
            </span>
            <span className="font-medium text-ink">{s.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ThemesChart({ themes }: { themes: { name: string; count: number; negative: number }[] }) {
  const data = themes.map((t) => ({ name: t.name, negative: t.negative, other: t.count - t.negative }));
  return (
    <div role="img" aria-label={`Top themes: ${themes.map((t) => `${t.name} ${t.count}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height={Math.max(180, data.length * 38 + 30)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: "#4A5873" }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#F6F7F9" }} contentStyle={{ borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 }} />
          <Bar isAnimationActive={false} dataKey="negative" name="Negative" stackId="a" fill={SENTIMENT_COLORS.negative} />
          <Bar isAnimationActive={false} dataKey="other" name="Other" stackId="a" fill="#2456E5" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
