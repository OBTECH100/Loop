"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Step {
  id: string;
  title: string;
  hint: string;
  href: string;
  done: boolean;
}
const KEY = "loop.onboarding.dismissed";

/** A short checklist for new workspaces. It disappears once everything is done, or when dismissed. */
export function Onboarding({ steps }: { steps: Step[] }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(KEY) === "1");
    } catch {
      setHidden(false);
    }
  }, []);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const pct = (done / steps.length) * 100;
  const R = 18;
  const C = 2 * Math.PI * R;

  return (
    <AnimatePresence>
      {!hidden && (
        <motion.section
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.25 }}
          aria-label="Getting started"
          className="overflow-hidden"
        >
          <div className="relative rounded-xl border border-surface-line bg-surface-card p-5 shadow-card">
            <button
              onClick={() => {
                setHidden(true);
                try {
                  localStorage.setItem(KEY, "1");
                } catch {
                  /* ignore */
                }
              }}
              aria-label="Dismiss getting started"
              className="absolute right-3 top-3 rounded-lg p-1 text-ink-faint hover:bg-surface-sunken hover:text-ink"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-4">
              <svg
                width="48"
                height="48"
                viewBox="0 0 48 48"
                className="shrink-0 -rotate-90"
                role="img"
                aria-label={`${done} of ${steps.length} steps done`}
              >
                <circle cx="24" cy="24" r={R} fill="none" stroke="rgb(var(--c-sunken))" strokeWidth="5" />
                <motion.circle
                  cx="24"
                  cy="24"
                  r={R}
                  fill="none"
                  stroke="rgb(var(--c-brand-600))"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={C}
                  initial={{ strokeDashoffset: C }}
                  animate={{ strokeDashoffset: C - (pct / 100) * C }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                />
              </svg>
              <div>
                <h2 className="text-[15px] font-semibold text-ink">
                  Get set up in {steps.length - done} {steps.length - done === 1 ? "step" : "steps"}
                </h2>
                <p className="text-[13px] text-ink-soft">
                  {done} of {steps.length} done
                </p>
              </div>
            </div>
            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {steps.map((s) => (
                <li key={s.id}>
                  <Link
                    href={s.href}
                    className={cn(
                      "flex h-full items-start gap-3 rounded-lg border p-3 transition-colors",
                      s.done
                        ? "border-positive-500/30 bg-positive-50"
                        : "border-surface-line hover:border-brand-500/50 hover:bg-brand-50/60",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                        s.done ? "border-positive-solid bg-positive-solid text-white" : "border-surface-line text-transparent",
                      )}
                    >
                      <Check size={12} aria-hidden="true" />
                    </span>
                    <span>
                      <span className={cn("block text-sm font-medium", s.done ? "text-ink-soft line-through" : "text-ink")}>{s.title}</span>
                      <span className="block text-xs text-ink-soft">{s.hint}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
