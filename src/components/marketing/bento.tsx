"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/marketing/reveal";

/** A card with a soft spotlight that follows the pointer. Pure CSS variables, no layout cost. */
export function SpotlightCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        ref.current!.style.setProperty("--mx", `${e.clientX - r.left}px`);
        ref.current!.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
      className={cn(
        "group relative h-full overflow-hidden rounded-2xl border border-surface-line bg-surface-card p-6 shadow-card transition-shadow duration-300 hover:shadow-pop",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: "radial-gradient(320px circle at var(--mx,50%) var(--my,50%), rgb(var(--c-brand-600) / 0.10), transparent 70%)",
        }}
      />
      <div className="relative flex h-full flex-col">{children}</div>
    </div>
  );
}

const Chip = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", tone)}>{children}</span>
);

const FEATURES = [
  {
    title: "AI feedback classification",
    body: "Every comment gets a sentiment, a score and a feature area, with a short reason you can check.",
    span: "md:col-span-2",
    visual: (
      <div className="mt-5 space-y-2 rounded-xl bg-surface p-3">
        {[
          ["“Charged twice for the March invoice.”", "Negative", "bg-negative-50 text-negative-700"],
          ["“Setup took under an hour. Loved it.”", "Positive", "bg-positive-50 text-positive-700"],
          ["“Does what it says.”", "Neutral", "bg-neutral-50 text-neutral-700"],
        ].map(([t, l, c]) => (
          <div key={t} className="flex items-center justify-between gap-3 rounded-lg bg-surface-card px-3 py-2 text-xs text-ink shadow-sm">
            <span className="truncate">{t}</span>
            <Chip tone={c!}>{l}</Chip>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Intelligent theme discovery",
    body: "Similar feedback groups into named themes, so patterns surface without manual tagging.",
    span: "",
    visual: (
      <div className="mt-5 flex flex-wrap gap-1.5">
        {["Billing", "Onboarding", "Performance", "Exports", "Security", "Pricing"].map((t, i) => (
          <Chip
            key={t}
            tone={i % 3 === 0 ? "bg-brand-50 text-brand-700" : i % 3 === 1 ? "bg-ai-50 text-ai-700" : "bg-surface-sunken text-ink-soft"}
          >
            {t}
          </Chip>
        ))}
      </div>
    ),
  },
  {
    title: "Customer sentiment analytics",
    body: "Volume, sentiment and channels over time, compared with the previous period.",
    span: "",
    visual: (
      <div className="mt-5 flex h-16 items-end gap-1.5" aria-hidden="true">
        {[30, 45, 38, 60, 52, 75, 68, 90].map((h, i) => (
          <span
            key={i}
            className="flex-1 rounded-t bg-brand-600/80 transition-all duration-500 group-hover:bg-brand-600"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    ),
  },
  {
    title: "Ask LOOP assistant",
    body: "Ask in plain language. Answers link back to the real customer comments behind them.",
    span: "md:col-span-2",
    visual: (
      <div className="mt-5 space-y-2 text-xs">
        <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-ink px-3 py-2 text-surface-card">
          Why is negative feedback increasing?
        </p>
        <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-surface-sunken px-3 py-2 text-ink">
          Billing mentions doubled this week. Here are the 4 records behind that.
        </p>
        <div className="flex gap-2">
          {[1, 2].map((n) => (
            <span key={n} className="flex-1 rounded-lg border border-surface-line bg-surface-card px-2.5 py-1.5 text-[11px] text-ink-soft">
              “…charged twice for…” <span className="font-medium text-brand-600">View original</span>
            </span>
          ))}
        </div>
      </div>
    ),
  },
  {
    title: "Voice-of-customer reports",
    body: "Turn any date range into a shareable document with themes, quotes and actions.",
    span: "",
    visual: (
      <div className="mt-5 space-y-1.5 rounded-xl bg-surface p-3" aria-hidden="true">
        <span className="block h-2 w-2/3 rounded bg-ink/80" />
        {[100, 92, 96, 60].map((w, i) => (
          <span key={i} className="block h-1.5 rounded bg-surface-line" style={{ width: `${w}%` }} />
        ))}
      </div>
    ),
  },
  {
    title: "Centralized feedback management",
    body: "Support tickets, reviews, surveys, call notes and community posts in one searchable inbox.",
    span: "",
    visual: (
      <div className="mt-5 flex flex-wrap gap-1.5">
        {["Support", "App store", "NPS", "Sales calls", "Community"].map((t) => (
          <Chip key={t} tone="bg-surface-sunken text-ink-soft">
            {t}
          </Chip>
        ))}
      </div>
    ),
  },
];

export function FeatureBento() {
  return (
    <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
      {FEATURES.map((f, i) => (
        <Reveal key={f.title} delay={(i % 3) * 0.06} className={f.span}>
          <SpotlightCard>
            <h3 className="font-semibold text-ink">{f.title}</h3>
            <p className="mt-1.5 text-sm text-ink-soft">{f.body}</p>
            {f.visual}
          </SpotlightCard>
        </Reveal>
      ))}
    </div>
  );
}
