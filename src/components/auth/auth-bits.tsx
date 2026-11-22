"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Staggers a form's children in. */
export function FormStagger({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
    >
      {children}
    </motion.div>
  );
}
export function Rise({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } }}
    >
      {children}
    </motion.div>
  );
}

/** Shakes when `trigger` changes to a new truthy key, to draw the eye to an error. */
export function Shake({ trigger, children }: { trigger: string | null; children: React.ReactNode }) {
  return (
    <motion.div key={trigger ?? "ok"} animate={trigger ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.4 }}>
      {children}
    </motion.div>
  );
}

const RULES = [
  { id: "len", label: "10+ characters", test: (p: string) => p.length >= 10 },
  { id: "letter", label: "A letter", test: (p: string) => /[A-Za-z]/.test(p) },
  { id: "num", label: "A number", test: (p: string) => /\d/.test(p) },
];

/** Live strength meter and checklist. The checklist mirrors the server's real password rules. */
export function PasswordStrength({ value }: { value: string }) {
  const met = RULES.filter((r) => r.test(value)).length;
  const bonus = (value.length >= 14 ? 1 : 0) + (/[^A-Za-z0-9]/.test(value) && /[A-Z]/.test(value) ? 1 : 0);
  const score = value ? Math.min(4, met + bonus - (met < 3 ? 0 : 0)) : 0;
  const label = !value ? "" : met < 3 ? "Too weak" : score >= 4 ? "Strong" : score === 3 ? "Good" : "Okay";
  const color = met < 3 ? "#E05252" : score >= 4 ? "#16A37A" : score === 3 ? "#315BEA" : "#E9A23B";
  return (
    <div aria-live="polite" className="mt-2 space-y-2">
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
            <motion.span
              className="block h-full rounded-full"
              initial={false}
              animate={{ width: score >= n ? "100%" : "0%", backgroundColor: color }}
              transition={{ duration: 0.25 }}
            />
          </span>
        ))}
        <span className="w-14 text-right text-xs font-medium" style={{ color: value ? color : undefined }}>
          {label}
        </span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.id} className={cn("flex items-center gap-1 text-xs transition-colors", ok ? "text-positive-700" : "text-ink-faint")}>
              <span
                className={cn(
                  "flex h-3.5 w-3.5 items-center justify-center rounded-full",
                  ok ? "bg-positive-solid text-white" : "bg-surface-sunken",
                )}
              >
                {ok && <Check size={9} strokeWidth={3.5} />}
              </span>
              {r.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Full-card success state shown briefly before redirecting. */
export function SuccessBurst({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      role="status"
      className="flex flex-col items-center py-10 text-center"
    >
      <motion.svg width="72" height="72" viewBox="0 0 72 72" fill="none" aria-hidden="true">
        <motion.circle
          cx="36"
          cy="36"
          r="30"
          stroke="#16A37A"
          strokeWidth="4"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5 }}
        />
        <motion.path
          d="M24 37l8 8 16-17"
          stroke="#16A37A"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.4, duration: 0.35 }}
        />
      </motion.svg>
      <motion.h1
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="mt-5 text-xl font-semibold text-ink"
      >
        {title}
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.75 }} className="mt-1 text-sm text-ink-soft">
        {subtitle}
      </motion.p>
    </motion.div>
  );
}
