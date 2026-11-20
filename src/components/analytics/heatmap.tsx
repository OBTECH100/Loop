"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { buildHeatmap } from "@/lib/heatmap";
import { cn } from "@/lib/utils";

const LEVEL = ["bg-surface-sunken", "bg-brand-600/20", "bg-brand-600/40", "bg-brand-600/65", "bg-brand-600/90"];
const MONTH = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
const LABEL = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** One square per day, in calendar weeks. Darker means more feedback. Select a day to open it in the inbox. */
export function ActivityHeatmap({ points }: { points: { date: string; total: number }[] }) {
  const { weeks, max } = buildHeatmap(points);
  const total = points.reduce((n, p) => n + p.total, 0);
  let lastMonth = "";
  return (
    <div>
      <div
        className="relative overflow-x-auto pb-1"
        role="group"
        aria-label={`Activity calendar: ${total} items over ${points.length} days, busiest day ${max}`}
      >
        <div className="flex gap-1.5">
          <div className="mt-[18px] grid grid-rows-7 gap-1 pr-1 text-[10px] text-ink-faint" aria-hidden="true">
            {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
              <span key={i} className="flex h-4 items-center">
                {d}
              </span>
            ))}
          </div>
          {weeks.map((week, wi) => {
            const first = week.find(Boolean);
            const m = first ? MONTH(first.date) : "";
            const showMonth = m !== "" && m !== lastMonth;
            if (showMonth) lastMonth = m;
            return (
              <motion.div
                key={wi}
                className="flex flex-col gap-1"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(wi * 0.015, 0.6) }}
              >
                <span className="h-3.5 text-[10px] leading-[14px] text-ink-faint" aria-hidden="true">
                  {showMonth ? m : ""}
                </span>
                {week.map((c, di) =>
                  c ? (
                    c.total > 0 ? (
                      <Link
                        key={di}
                        href={`/inbox?from=${c.date}&to=${c.date}`}
                        aria-label={`${LABEL(c.date)}: ${c.total} ${c.total === 1 ? "item" : "items"}`}
                        title={`${LABEL(c.date)}: ${c.total}`}
                        className={cn(
                          "h-4 w-4 rounded-[4px] transition-transform hover:scale-125 hover:ring-2 hover:ring-brand-600/40",
                          LEVEL[c.level],
                        )}
                      />
                    ) : (
                      <span key={di} title={`${LABEL(c.date)}: none`} className={cn("h-4 w-4 rounded-[4px]", LEVEL[0])} />
                    )
                  ) : (
                    <span key={di} className="h-4 w-4" aria-hidden="true" />
                  ),
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-ink-faint" aria-hidden="true">
        Less
        {LEVEL.map((l) => (
          <span key={l} className={cn("h-3 w-3 rounded-[3px]", l)} />
        ))}
        More
      </div>
    </div>
  );
}
