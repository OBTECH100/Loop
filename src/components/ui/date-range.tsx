"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Popover } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";

const PRESETS = [
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
] as const;

/**
 * URL-driven date range. Selecting a preset or applying a custom range navigates with the same
 * query string the server already understands (range, or from + to), keeping other params intact.
 */
export function DateRangePicker({
  range,
  from,
  to,
  extra,
}: {
  range: string;
  from?: string;
  to?: string;
  extra?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [f, setF] = useState(from ?? "");
  const [t, setT] = useState(to ?? "");
  const custom = !!(from && to);
  const label = custom ? `${from} → ${to}` : (PRESETS.find((p) => p.id === range)?.label ?? "Last 30 days");

  const go = (params: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...extra, ...params })) if (v) sp.set(k, v);
    router.push(`${pathname}${sp.size ? `?${sp}` : ""}`);
  };

  return (
    <Popover
      label="Date range"
      className="w-72"
      trigger={({ toggle, props }) => (
        <Button variant="secondary" size="md" onClick={toggle} {...props}>
          <CalendarDays size={16} aria-hidden="true" />
          {label}
        </Button>
      )}
    >
      {(close) => (
        <div className="p-1">
          <ul>
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => {
                    go({ range: p.id });
                    close();
                  }}
                  className={cn(
                    "flex w-full rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-sunken",
                    !custom && range === p.id && "bg-brand-50 font-medium text-brand-700",
                  )}
                >
                  {p.label}
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-1 space-y-2 border-t border-surface-line p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!f || !t) return;
              go({ from: f, to: t });
              close();
            }}
          >
            <p className="text-xs font-medium text-ink-soft">Custom range</p>
            <label className="block text-xs text-ink-soft">
              From
              <input
                type="date"
                value={f}
                onChange={(e) => setF(e.target.value)}
                max={t || undefined}
                required
                className={cn(inputClass, "mt-1")}
              />
            </label>
            <label className="block text-xs text-ink-soft">
              To
              <input
                type="date"
                value={t}
                onChange={(e) => setT(e.target.value)}
                min={f || undefined}
                required
                className={cn(inputClass, "mt-1")}
              />
            </label>
            <Button type="submit" size="sm" className="w-full">
              Apply range
            </Button>
          </form>
        </div>
      )}
    </Popover>
  );
}
