"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useInView, useReducedMotion } from "framer-motion";

/** Parent that reveals its StaggerItem children one after another as they enter the viewport. */
export function Stagger({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: delay } } }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" } } }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Counts a number up when it scrolls into view. The server renders the real value, so it is correct
 * without JavaScript and for screen readers; non-numeric text such as "—" is left untouched.
 */
export function AnimatedValue({ value, className }: { value: string; className?: string }) {
  const m = /^(\d[\d,]*)(\.\d+)?(%?)$/.exec(value);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const inView = useInView(ref, { once: true });
  const [text, setText] = useState(value);

  useEffect(() => {
    if (!m || reduce || !inView) return;
    const target = parseFloat(`${m[1]!.replace(/,/g, "")}${m[2] ?? ""}`);
    const decimals = m[2] ? m[2].length - 1 : 0;
    const controls = animate(0, target, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (v) => setText(`${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${m[3]}`),
      onComplete: () => setText(value),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, value, reduce]);

  return (
    <p ref={ref} className={className}>
      {text}
    </p>
  );
}
