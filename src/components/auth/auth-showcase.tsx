"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { BarChart3, MessageSquareQuote, ShieldCheck, Sparkles, Tags } from "lucide-react";

const QUOTES = [
  { text: "I was charged twice for the same invoice this month.", tag: "Billing", tone: "#E05252", channel: "Support ticket" },
  { text: "The new export is exactly what our finance team asked for.", tag: "Reporting", tone: "#16A37A", channel: "App store review" },
  { text: "Would love single sign-on so onboarding is one click.", tag: "Enterprise security", tone: "#E9A23B", channel: "Survey" },
] as const;
const FEATURES = [
  { icon: Sparkles, label: "AI sentiment on every comment" },
  { icon: Tags, label: "Themes found automatically" },
  { icon: BarChart3, label: "Trends you can act on" },
  { icon: ShieldCheck, label: "Private to your workspace" },
];

const BUBBLES = [
  { label: "Positive", color: "#16A37A", x: "8%", delay: 0, dur: 17 },
  { label: "Negative", color: "#E05252", x: "22%", delay: 5, dur: 21 },
  { label: "Neutral", color: "#E9A23B", x: "78%", delay: 2, dur: 19 },
  { label: "Positive", color: "#16A37A", x: "90%", delay: 9, dur: 23 },
  { label: "Billing", color: "#4B73F0", x: "66%", delay: 12, dur: 20 },
  { label: "Onboarding", color: "#8B5CF6", x: "35%", delay: 7, dur: 22 },
];

/** Full-page animated background: drifting colour fields, a dot grid, a closing ring and a cursor spotlight. Decorative only. */
export function AuthBackdrop() {
  const reduce = useReducedMotion();
  const mx = useSpring(useMotionValue(50), { stiffness: 60, damping: 20 });
  const my = useSpring(useMotionValue(30), { stiffness: 60, damping: 20 });
  const spotlight = useMotionTemplate`radial-gradient(520px circle at ${mx}% ${my}%, rgba(75,115,240,0.22), transparent 70%)`;

  useEffect(() => {
    if (reduce) return;
    const move = (e: PointerEvent) => {
      mx.set((e.clientX / window.innerWidth) * 100);
      my.set((e.clientY / window.innerHeight) * 100);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [reduce, mx, my]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-navy-900" aria-hidden="true">
      <motion.div
        className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-brand-600/40 blur-3xl"
        animate={reduce ? undefined : { x: [0, 80, 0], y: [0, 50, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-ai-500/30 blur-3xl"
        animate={reduce ? undefined : { x: [0, -70, 0], y: [0, -50, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div className="absolute inset-0" style={reduce ? undefined : { background: spotlight }} />
      {!reduce &&
        BUBBLES.map((b, n) => (
          <motion.span
            key={n}
            className="absolute bottom-[-3rem] flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1 text-[11px] text-white/70 backdrop-blur-sm"
            style={{ left: b.x }}
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: "-110vh", opacity: [0, 0.9, 0.9, 0] }}
            transition={{ duration: b.dur, delay: b.delay, repeat: Infinity, ease: "linear" }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: b.color }} />
            {b.label}
          </motion.span>
        ))}
      <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px]" />
      <svg
        className="absolute left-1/2 top-1/2 h-[900px] w-[900px] -translate-x-1/2 -translate-y-1/2 opacity-[0.18]"
        viewBox="0 0 100 100"
        fill="none"
      >
        <defs>
          <linearGradient id="authring" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#4B73F0" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <motion.circle
          cx="50"
          cy="50"
          r="42"
          stroke="url(#authring)"
          strokeWidth="0.35"
          strokeLinecap="round"
          initial={{ pathLength: 0.2 }}
          animate={reduce ? { pathLength: 0.85 } : { pathLength: [0.15, 0.9, 0.15], rotate: 360 }}
          transition={{ duration: 16, repeat: Infinity, ease: "linear" }}
          style={{ originX: "50%", originY: "50%" }}
        />
        <circle cx="50" cy="50" r="31" stroke="#fff" strokeOpacity="0.25" strokeWidth="0.2" />
        <circle cx="50" cy="50" r="20" stroke="#fff" strokeOpacity="0.15" strokeWidth="0.2" />
      </svg>
    </div>
  );
}

/** Rotating example quote and feature chips shown under the card. The quotes are illustrative, not real data. */
export function AuthTicker() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % QUOTES.length), 4200);
    return () => clearInterval(t);
  }, [reduce]);
  const q = QUOTES[i]!;

  return (
    <div className="mt-8 w-full max-w-xl text-center" aria-hidden="true">
      <div className="mx-auto h-[4.5rem] max-w-md">
        <AnimatePresence mode="wait">
          <motion.figure
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.18 } }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <MessageSquareQuote size={15} className="mx-auto mb-1.5 text-white/40" />
            <blockquote className="text-sm text-white/85">“{q.text}”</blockquote>
            <figcaption className="mt-1.5 flex items-center justify-center gap-2 text-xs text-white/50">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: q.tone }} />
              {q.tag} · {q.channel}
            </figcaption>
          </motion.figure>
        </AnimatePresence>
      </div>
      <p className="mt-1 text-[10px] uppercase tracking-widest text-white/30">Illustrative examples</p>
      <ul className="mt-4 flex flex-wrap justify-center gap-2">
        {FEATURES.map((f, n) => (
          <motion.li
            key={f.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + n * 0.08 }}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs text-white/75 backdrop-blur"
          >
            <f.icon size={12} className="text-[#B79BFF]" /> {f.label}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
