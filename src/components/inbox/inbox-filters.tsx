"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { selectClass, inputClass } from "@/components/ui/field";
import { CHANNELS, CHANNEL_LABEL, SENTIMENT_LABEL, STATUSES, STATUS_LABEL } from "@/lib/labels";
import { Sentiment } from "@prisma/client";

export interface ActiveFilters {
  q?: string;
  channel?: string;
  status?: string;
  sentiment?: string;
  theme?: string;
  from?: string;
  to?: string;
}

/** Filters live in the URL, so every view is shareable and the server renders the matching rows. */
export function InboxFilters({ active, themes }: { active: ActiveFilters; themes: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(active.q ?? "");
  const first = useRef(true);

  const push = (next: ActiveFilters) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) sp.set(k, v);
    start(() => router.push(`${pathname}${sp.size ? `?${sp}` : ""}`));
  };
  const set = (k: keyof ActiveFilters, v: string) => push({ ...active, [k]: v || undefined });

  // Debounce typing so the server is not queried on every keystroke.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      if ((active.q ?? "") !== q.trim()) push({ ...active, q: q.trim() || undefined });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => setQ(active.q ?? ""), [active.q]);

  const count = Object.values(active).filter(Boolean).length;
  return (
    <div role="search" aria-label="Filter feedback" className="mb-4 space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="relative col-span-2">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <input
            name="q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search words, “phrases”, or customer"
            aria-label="Search feedback"
            className={cn(inputClass, "h-10 pl-9 pr-9")}
          />
          {pending ? (
            <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-faint" aria-label="Updating" />
          ) : (
            q && (
              <button
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-faint hover:text-ink"
              >
                <X size={15} />
              </button>
            )
          )}
        </div>
        <select value={active.channel ?? ""} onChange={(e) => set("channel", e.target.value)} aria-label="Channel" className={selectClass}>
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
          className={selectClass}
        >
          <option value="">All sentiment</option>
          {Object.values(Sentiment).map((s) => (
            <option key={s} value={s}>
              {SENTIMENT_LABEL[s]}
            </option>
          ))}
        </select>
        <select value={active.theme ?? ""} onChange={(e) => set("theme", e.target.value)} aria-label="Theme" className={selectClass}>
          <option value="">{themes.length ? "All themes" : "No themes yet"}</option>
          {themes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select value={active.status ?? ""} onChange={(e) => set("status", e.target.value)} aria-label="Status" className={selectClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs text-ink-soft sm:flex sm:flex-wrap sm:items-center">
        <label className="flex min-w-0 items-center gap-2">
          From
          <input
            type="date"
            value={active.from ?? ""}
            max={active.to || undefined}
            onChange={(e) => set("from", e.target.value)}
            className={cn(inputClass, "h-9 w-full min-w-0 sm:w-auto")}
          />
        </label>
        <label className="flex min-w-0 items-center gap-2">
          To
          <input
            type="date"
            value={active.to ?? ""}
            min={active.from || undefined}
            onChange={(e) => set("to", e.target.value)}
            className={cn(inputClass, "h-9 w-full min-w-0 sm:w-auto")}
          />
        </label>
        {count > 0 && (
          <button
            onClick={() => push({})}
            className="col-span-2 inline-flex items-center gap-1 font-medium text-brand-600 hover:underline sm:ml-auto"
          >
            <X size={13} aria-hidden="true" /> Clear {count} {count === 1 ? "filter" : "filters"}
          </button>
        )}
      </div>
    </div>
  );
}
