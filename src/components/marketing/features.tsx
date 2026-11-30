import { cn } from "@/lib/utils";

const Chip = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium", tone)}>{children}</span>
);

/** Panel that frames a small, static illustration of the feature. Sample content only. */
const Panel = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <div role="img" aria-label={label} className="rounded-lg border border-surface-line bg-surface p-5">
    {children}
  </div>
);

const SHOWCASE = [
  {
    title: "AI feedback classification",
    body: "Every comment gets a sentiment, a score and a feature area, with a short reason you can check.",
    visual: (
      <Panel label="Sample comments with their sentiment">
        <div className="space-y-2">
          {[
            ["“Charged twice for the March invoice.”", "Negative", "bg-negative-50 text-negative-700"],
            ["“Setup took under an hour. Loved it.”", "Positive", "bg-positive-50 text-positive-700"],
            ["“Does what it says.”", "Neutral", "bg-neutral-50 text-neutral-700"],
          ].map(([t, l, c]) => (
            <div key={t} className="flex items-center justify-between gap-3 rounded-md border border-surface-line bg-surface-card px-3 py-2.5 text-sm text-ink">
              <span className="truncate">{t}</span>
              <Chip tone={c!}>{l}</Chip>
            </div>
          ))}
        </div>
      </Panel>
    ),
  },
  {
    title: "Intelligent theme discovery",
    body: "Similar feedback groups into named themes, so patterns surface without manual tagging.",
    visual: (
      <Panel label="Sample themes with mention counts">
        <ul className="divide-y divide-surface-line rounded-md border border-surface-line bg-surface-card text-sm">
          {[
            ["Billing", "128", "+24%"],
            ["Onboarding", "94", "−6%"],
            ["Exports", "61", "+9%"],
            ["Performance", "47", "0%"],
          ].map(([n, c, d]) => (
            <li key={n} className="flex items-center justify-between px-3 py-2.5">
              <span className="font-medium text-ink">{n}</span>
              <span className="flex items-center gap-4 text-ink-soft tabular-nums">
                <span>{c} mentions</span>
                <span className={cn("w-10 text-right", d!.startsWith("+") ? "text-negative-700" : d!.startsWith("−") ? "text-positive-700" : "text-ink-soft")}>{d}</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    ),
  },
  {
    title: "Ask LOOP assistant",
    body: "Ask in plain language. Answers link back to the real customer comments behind them.",
    visual: (
      <Panel label="Sample question and answer with linked comments">
        <div className="space-y-2.5 text-sm">
          <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-ink px-3 py-2 text-surface-card">Why is negative feedback increasing?</p>
          <p className="w-fit max-w-[92%] rounded-lg border border-surface-line bg-surface-card px-3 py-2 text-ink">
            Billing mentions doubled this week. Here are the 4 records behind that.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {["“…charged twice for…”", "“…invoice shows two…”"].map((q) => (
              <span key={q} className="rounded-md border border-surface-line bg-surface-card px-3 py-2 text-xs text-ink-soft">
                {q} <span className="font-medium text-brand-700">View original</span>
              </span>
            ))}
          </div>
        </div>
      </Panel>
    ),
  },
];

const LIST = [
  { title: "Customer sentiment analytics", body: "Volume, sentiment and channels over time, compared with the previous period." },
  { title: "Voice-of-customer reports", body: "Turn any date range into a shareable document with themes, quotes and actions." },
  { title: "Centralized feedback management", body: "Support tickets, reviews, surveys, call notes and community posts in one searchable inbox." },
];

export function FeatureShowcase() {
  return (
    <div className="mt-12 border-t border-surface-line">
      {SHOWCASE.map((f) => (
        <div key={f.title} className="grid grid-cols-1 gap-8 border-b border-surface-line py-12 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <h3 className="text-xl font-semibold tracking-tight text-ink">{f.title}</h3>
            <p className="mt-3 max-w-md leading-relaxed text-ink-soft">{f.body}</p>
          </div>
          <div className="lg:col-span-7">{f.visual}</div>
        </div>
      ))}
    </div>
  );
}

export function FeatureList() {
  return (
    <dl className="grid grid-cols-1 gap-x-10 gap-y-8 pt-12 md:grid-cols-3">
      {LIST.map((f) => (
        <div key={f.title}>
          <dt className="font-semibold text-ink">{f.title}</dt>
          <dd className="mt-2 text-sm leading-relaxed text-ink-soft">{f.body}</dd>
        </div>
      ))}
    </dl>
  );
}
