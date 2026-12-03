"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { animate, motion, useInView, useReducedMotion, type Variants } from "framer-motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.02 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
};

/** Children fade up one after another. Wrap a grid or stack, and mark children with <Item>. */
export function Stagger({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={container} initial="hidden" animate="show">
      {children}
    </motion.div>
  );
}
export function Item({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={item}>
      {children}
    </motion.div>
  );
}

/**
 * Counts up to the number found in `text` (e.g. "1,284", "50%", "16.7%") when scrolled into view.
 * Server output already holds the final text, so nothing is hidden without JavaScript.
 */
export function CountUp({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const m = /^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(text);

  useIsoLayoutEffect(() => {
    if (!m || reduce || !ref.current) return;
    ref.current.textContent = `${m[1]}0${m[3]}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!m || reduce || !inView || !ref.current) return;
    const target = Number(m[2]!.replace(/,/g, ""));
    const decimals = m[2]!.includes(".") ? m[2]!.split(".")[1]!.length : 0;
    const c = animate(0, target, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        if (ref.current)
          ref.current.textContent = `${m[1]}${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${m[3]}`;
      },
      onComplete: () => {
        if (ref.current) ref.current.textContent = text;
      },
    });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  return (
    <p ref={ref} className={className} suppressHydrationWarning>
      {text}
    </p>
  );
}

/** Tiny trend line that draws itself in. */
export function Sparkline({ values, color = "#0E7490", className }: { values: number[]; color?: string; className?: string }) {
  if (values.length < 2 || Math.max(...values) === 0) return null;
  const max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 28 - (v / max) * 24 - 2] as const);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`sp-${color.slice(1)}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,28 ${line} 100,28`} fill={`url(#sp-${color.slice(1)})`} />
      <motion.polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
    </svg>
  );
}

// Names used by pages written earlier (dashboard, themes, KPI cards).
export const StaggerItem = Item;
export function AnimatedValue({ value, className }: { value: string; className?: string }) {
  return <CountUp text={value} className={className} />;
}
