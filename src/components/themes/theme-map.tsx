"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { negativeShareColor, packBubbles } from "@/lib/bubble-pack";

export interface MapTheme {
  id: string;
  name: string;
  count: number;
  positive: number;
  neutral: number;
  negative: number;
  spike: boolean;
}

/**
 * Every theme as a bubble: area is the number of mentions, colour is the share of negative feedback
 * (green to red). Select a bubble to open the theme. Themes with no classified feedback are shown in neutral blue.
 */
function Bubbles({
  themes,
  W,
  H,
  minR,
  maxR,
  aspect,
}: {
  themes: MapTheme[];
  W: number;
  H: number;
  minR: number;
  maxR: number;
  aspect: number;
}) {
  const router = useRouter();
  const [hover, setHover] = useState<string | null>(null);
  const bubbles = useMemo(
    () =>
      packBubbles(
        themes.map((t) => ({ id: t.id, value: t.count })),
        { width: W, height: H, minR, maxR, aspect },
      ),
    [themes, W, H, minR, maxR, aspect],
  );
  const byId = useMemo(() => new Map(themes.map((t) => [t.id, t])), [themes]);
  const active = hover ? bubbles.find((b) => b.id === hover) : undefined;
  const activeTheme = hover ? byId.get(hover) : undefined;
  const share = (t: MapTheme) => {
    const c = t.positive + t.neutral + t.negative;
    return c ? t.negative / c : null;
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="group"
        aria-label="Theme map. Bubble size is mentions, colour is the share of negative feedback."
      >
        {bubbles.map((b, i) => {
          const t = byId.get(b.id)!;
          const s = share(t);
          const fill = s === null ? "rgb(75 115 240)" : negativeShareColor(s);
          const chars = Math.max(4, Math.floor(b.r / 3.6));
          const label = t.name.length > chars ? `${t.name.slice(0, chars - 1).trimEnd()}…` : t.name;
          return (
            <motion.g
              key={b.id}
              role="link"
              tabIndex={0}
              aria-label={`${t.name}: ${t.count} mentions${s === null ? "" : `, ${Math.round(s * 100)}% negative`}`}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              whileHover={{ scale: 1.06 }}
              transition={{ type: "spring", stiffness: 260, damping: 20, delay: Math.min(i * 0.05, 0.6) }}
              style={{ transformBox: "fill-box", transformOrigin: "center", cursor: "pointer", outline: "none" }}
              onClick={() => router.push(`/themes/${b.id}`)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), router.push(`/themes/${b.id}`))}
              onMouseEnter={() => setHover(b.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(b.id)}
              onBlur={() => setHover(null)}
            >
              {t.spike && (
                <circle
                  cx={b.x}
                  cy={b.y}
                  r={b.r}
                  fill="none"
                  stroke={fill}
                  strokeWidth="2"
                  className="animate-pulse-ring"
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                />
              )}
              <circle
                cx={b.x}
                cy={b.y}
                r={b.r}
                fill={fill}
                fillOpacity={hover === b.id ? 0.95 : 0.82}
                stroke="rgb(var(--c-card))"
                strokeWidth="3"
              />
              {b.r >= 22 && (
                <>
                  {b.r >= 34 && (
                    <text x={b.x} y={b.y - 3} textAnchor="middle" fontSize="11" fontWeight="600" fill="#fff" pointerEvents="none">
                      {label}
                    </text>
                  )}
                  <text
                    x={b.x}
                    y={b.r >= 34 ? b.y + 13 : b.y + 4}
                    textAnchor="middle"
                    fontSize={b.r >= 34 ? 13 : 11}
                    fontWeight="700"
                    fill="#fff"
                    pointerEvents="none"
                  >
                    {t.count}
                  </text>
                </>
              )}
            </motion.g>
          );
        })}
      </svg>

      {active && activeTheme && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-surface-line bg-surface-card px-3 py-2 text-xs shadow-pop"
          style={{ left: `${(active.x / W) * 100}%`, top: `${((active.y - active.r - 6) / H) * 100}%` }}
        >
          <p className="font-semibold text-ink">{activeTheme.name}</p>
          <p className="text-ink-soft">
            {activeTheme.count} {activeTheme.count === 1 ? "mention" : "mentions"}
            {share(activeTheme) !== null && ` · ${Math.round(share(activeTheme)! * 100)}% negative`}
            {activeTheme.spike && " · spiking"}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Wide canvas from the `sm` breakpoint up, and a taller, roomier canvas on phones, so bubbles and labels stay a readable
 * size instead of shrinking with the screen.
 */
export function ThemeMap({ themes }: { themes: MapTheme[] }) {
  return (
    <div>
      <div className="hidden sm:block">
        <Bubbles themes={themes} W={640} H={340} minR={16} maxR={64} aspect={1.3} />
      </div>
      <div className="sm:hidden">
        <Bubbles themes={themes} W={360} H={340} minR={20} maxR={54} aspect={0.8} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-soft">
        <span>Bubble area = mentions. Select one to open it.</span>
        <span className="flex items-center gap-2">
          Healthy
          <span
            className="h-2 w-28 rounded-full"
            style={{ background: `linear-gradient(90deg, ${negativeShareColor(0)}, ${negativeShareColor(0.5)}, ${negativeShareColor(1)})` }}
            aria-hidden="true"
          />
          Mostly negative
        </span>
      </div>
    </div>
  );
}
