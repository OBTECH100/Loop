"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BarChart3, MessageSquareQuote, Sparkles, Tags } from "lucide-react";
import { LoopMark } from "@/components/ui/wordmark";

const QUOTES = [
  { text: "I was charged twice for the same invoice this month.", tag: "Billing", tone: "negative", channel: "Support ticket" },
  { text: "The new export is exactly what our finance team asked for.", tag: "Reporting", tone: "positive", channel: "App store review" },
  { text: "Would love single sign-on so onboarding is one click.", tag: "Enterprise security", tone: "neutral", channel: "Survey" },
] as const;
const TONE = { negative: "#E05252", positive: "#16A37A", neutral: "#E9A23B" } as const;
const FEATURES = [
  { icon: Sparkles, label: "AI sentiment on every comment" },
  { icon: Tags, label: "Themes found automatically" },
  { icon: BarChart3, label: "Trends you can act on" },
];

/** Decorative brand panel. It is aria-hidden: the quotes are illustrative, not real customer data. */
export function AuthShowcase() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % QUOTES.length), 4200);
    return () => clearInterval(t);
  }, [reduce]);
  const q = QUOTES[i]!;

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white" aria-hidden="true">
      {/* drifting colour fields */}
      <motion.div
        className="absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-brand-600/40 blur-3xl"
        animate={reduce ? undefined : { x: [0, 60, 0], y: [0, 40, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -bottom-40 -right-24 h-[26rem] w-[26rem] rounded-full bg-ai-500/30 blur-3xl"
        animate={reduce ? undefined : { x: [0, -50, 0], y: [0, -40, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />

      {/* the loop motif: a ring that keeps closing */}
      <svg className="absolute right-[-120px] top-[18%] h-[420px] w-[420px] opacity-30" viewBox="0 0 100 100" fill="none">
        <motion.circle
          cx="50"
          cy="50"
          r="42"
          stroke="url(#ringg)"
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeDasharray="0.1 1"
          initial={{ pathLength: 0, rotate: 0 }}
          animate={reduce ? { pathLength: 0.85 } : { pathLength: [0.15, 0.85, 0.15], rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
          style={{ originX: "50%", originY: "50%" }}
        />
        <circle cx="50" cy="50" r="30" stroke="#fff" strokeOpacity="0.12" strokeWidth="0.4" />
        <defs>
          <linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#4B73F0" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
      </svg>

      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="relative flex items-center gap-2 text-lg font-semibold"
      >
        <LoopMark size={26} /> LOOP
      </motion.div>

      <div className="relative">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="max-w-md text-4xl font-semibold leading-[1.1] tracking-tight"
        >
          Hear every customer.
          <span className="block bg-gradient-to-r from-brand-500 to-[#B79BFF] bg-clip-text text-transparent">Act with confidence.</span>
        </motion.h2>

        <div className="mt-9 h-[9.5rem] max-w-md">
          <AnimatePresence mode="wait">
            <motion.figure
              key={i}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, transition: { duration: 0.2 } }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-md"
            >
              <MessageSquareQuote size={18} className="text-white/50" />
              <blockquote className="mt-2 text-[15px] leading-relaxed text-white/90">“{q.text}”</blockquote>
              <figcaption className="mt-3 flex items-center gap-2 text-xs text-white/60">
                <span className="h-2 w-2 rounded-full" style={{ background: TONE[q.tone] }} />
                {q.tag} · {q.channel}
              </figcaption>
            </motion.figure>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-[11px] text-white/40">Illustrative examples</p>
      </div>

      <ul className="relative flex flex-wrap gap-2.5">
        {FEATURES.map((f, n) => (
          <motion.li
            key={f.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + n * 0.1 }}
            className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-1.5 text-xs text-white/80 backdrop-blur"
          >
            <f.icon size={13} className="text-[#B79BFF]" /> {f.label}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
