"use client";

import { useTransition } from "react";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { DateRangePicker } from "@/components/ui/date-range";
import { selectClass } from "@/components/ui/field";
import { CHANNELS, CHANNEL_LABEL, SENTIMENT_LABEL } from "@/lib/labels";
import { Sentiment } from "@prisma/client";

interface Active {
  range: string;
  from?: string;
  to?: string;
  channel?: string;
  sentiment?: string;
  theme?: string;
}

export function AnalyticsFilters({ active, themes }: { active: Active; themes: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const set = (k: "channel" | "sentiment" | "theme", v: string) => {
    const next = { ...active, [k]: v || undefined };
    const sp = new URLSearchParams();
    if (next.from && next.to) {
      sp.set("from", next.from);
      sp.set("to", next.to);
    } else sp.set("range", next.range);
    for (const key of ["channel", "sentiment", "theme"] as const) if (next[key]) sp.set(key, next[key]!);
    start(() => router.push(`${pathname}?${sp}`));
  };
  const hasFilters = !!(active.channel || active.sentiment || active.theme);
  return (
    <div role="search" aria-label="Analytics filters" className="flex flex-wrap items-center gap-2">
      <DateRangePicker
        range={active.range}
        from={active.from}
        to={active.to}
        extra={{ channel: active.channel, sentiment: active.sentiment, theme: active.theme }}
      />
      <select
        value={active.channel ?? ""}
        onChange={(e) => set("channel", e.target.value)}
        aria-label="Channel"
        className={cn(selectClass, "w-auto")}
      >
        <option value="">All channels</option>
        {CHANNELS.map((c) => (
          <option key={c} value={c}>
            {CHANNEL_LABEL[c]}
          </option>
        ))}
      </select>
      <select
        value={active.sentiment ?? ""}
        onChange={(e) => set("sentiment", e.target.value)}
        aria-label="Sentiment"
        className={cn(selectClass, "w-auto")}
      >
        <option value="">All sentiment</option>
        {Object.values(Sentiment).map((s) => (
          <option key={s} value={s}>
            {SENTIMENT_LABEL[s]}
          </option>
        ))}
      </select>
      <select
        value={active.theme ?? ""}
        onChange={(e) => set("theme", e.target.value)}
        aria-label="Theme"
        className={cn(selectClass, "w-auto max-w-[12rem]")}
      >
        <option value="">{themes.length ? "All themes" : "No themes yet"}</option>
        {themes.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      {pending && <Loader2 size={16} className="animate-spin text-ink-faint" aria-label="Updating" />}
      {hasFilters && (
        <button
          onClick={() => {
            const sp = new URLSearchParams();
            if (active.from && active.to) {
              sp.set("from", active.from);
              sp.set("to", active.to);
            } else sp.set("range", active.range);
            start(() => router.push(`${pathname}?${sp}`));
          }}
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
        >
          <X size={13} aria-hidden="true" /> Clear filters
        </button>
      )}
    </div>
  );
}
