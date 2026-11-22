"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "Collect customer feedback", body: "Add feedback by hand, import a CSV, or connect channels as they become available." },
  { title: "Let AI understand it", body: "Sentiment, feature area and themes are assigned automatically and can be reviewed." },
  { title: "Discover important insights", body: "Spot growing issues and spikes before they become escalations." },
  { title: "Make better decisions", body: "Prioritise with evidence, then share a report your whole team can act on." },
];

function Visual({ step }: { step: number }) {
  if (step === 0)
    return (
      <div className="space-y-2">
        {["Support ticket", "App store review", "NPS survey"].map((c, i) => (
          <motion.div
            key={c}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center justify-between rounded-lg border border-surface-line bg-surface-card px-3 py-2.5 text-sm shadow-sm"
          >
            <span className="text-ink">{c}</span>
            <span className="text-xs text-ink-faint">added</span>
          </motion.div>
        ))}
      </div>
    );
  if (step === 1)
    return (
      <div className="space-y-2">
        {[
          ["Negative", "bg-negative-500", "w-[85%]"],
          ["Positive", "bg-positive-500", "w-[62%]"],
          ["Neutral", "bg-neutral-500", "w-[40%]"],
        ].map(([l, c, w], i) => (
          <div key={l} className="rounded-lg border border-surface-line bg-surface-card px-3 py-2.5 shadow-sm">
            <div className="mb-1.5 flex justify-between text-xs text-ink-soft">
              <span>{l}</span>
              <span>classified</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
              <motion.div
                className={cn("h-full rounded-full", c, w)}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                style={{ originX: 0 }}
                transition={{ delay: 0.15 + i * 0.12, duration: 0.6 }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  if (step === 2)
    return (
      <div className="rounded-lg border border-surface-line bg-surface-card p-3 shadow-sm">
        <p className="mb-2 text-xs font-medium text-ink-soft">Emerging issues</p>
        {[
          ["Billing issues", "+24%"],
          ["Data import", "New"],
          ["Exports", "+9%"],
        ].map(([n, d], i) => (
          <motion.div
            key={n}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center justify-between border-t border-surface-line py-2 text-sm first:border-0"
          >
            <span className="text-ink">{n}</span>
            <span className="rounded-full bg-negative-50 px-2 py-0.5 text-xs font-medium text-negative-700">{d}</span>
          </motion.div>
        ))}
      </div>
    );
  return (
    <div className="space-y-2 rounded-lg border border-surface-line bg-surface-card p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wider text-brand-600">Voice of Customer</p>
      <p className="text-sm font-semibold text-ink">Recommended actions</p>
      {["Review billing complaints", "Investigate the import spike"].map((a, i) => (
        <motion.p
          key={a}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.12 }}
          className="flex items-center gap-2 text-sm text-ink"
        >
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-positive-solid text-[10px] text-white">✓</span>
          {a}
        </motion.p>
      ))}
    </div>
  );
}

/** Four steps; the active one advances on its own until the visitor picks one. */
export function HowItWorks() {
  const [i, setI] = useState(0);
  const [manual, setManual] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (manual || reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % STEPS.length), 4500);
    return () => clearInterval(t);
  }, [manual, reduce]);

  return (
    <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
      <ol className="space-y-2" aria-label="How LOOP works">
        {STEPS.map((s, idx) => (
          <li key={s.title}>
            <button
              onClick={() => {
                setI(idx);
                setManual(true);
              }}
              aria-current={i === idx ? "step" : undefined}
              className={cn(
                "relative w-full overflow-hidden rounded-xl border p-4 text-left transition-colors",
                i === idx ? "border-brand-500/40 bg-brand-50/70" : "border-transparent hover:bg-surface-sunken",
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                    i === idx ? "bg-brand-solid text-white" : "bg-surface-sunken text-ink-soft",
                  )}
                >
                  {idx + 1}
                </span>
                <span>
                  <span className="block font-semibold text-ink">{s.title}</span>
                  <AnimatePresence initial={false}>
                    {i === idx && (
                      <motion.span
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="block overflow-hidden text-sm text-ink-soft"
                      >
                        <span className="block pt-1">{s.body}</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
              </div>
              {i === idx && !manual && !reduce && (
                <motion.span
                  key={`bar-${i}`}
                  className="absolute bottom-0 left-0 h-0.5 bg-brand-600"
                  initial={{ width: 0 }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 4.5, ease: "linear" }}
                />
              )}
            </button>
          </li>
        ))}
      </ol>
      <div className="relative min-h-[15rem] rounded-2xl border border-surface-line bg-surface p-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
          >
            <Visual step={i} />
          </motion.div>
        </AnimatePresence>
        <p className="absolute bottom-2 right-3 text-[10px] text-ink-faint">Illustration</p>
      </div>
    </div>
  );
}
