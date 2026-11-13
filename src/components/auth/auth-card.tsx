"use client";

import Link from "next/link";
import { useRef } from "react";
import { usePathname } from "next/navigation";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";

const TABS = [
  { href: "/login", label: "Log in" },
  { href: "/register", label: "Create account" },
];

/** Centered card: rises in, tilts gently toward the pointer, and hosts the sliding Log in / Create account switch. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rx = useSpring(useTransform(py, [-0.5, 0.5], [3, -3]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(px, [-0.5, 0.5], [-4, 4]), { stiffness: 120, damping: 18 });

  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-md [perspective:1200px]"
      onPointerMove={(e) => {
        if (reduce || !ref.current || e.pointerType !== "mouse") return;
        const r = ref.current.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width - 0.5);
        py.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
    >
      <motion.div ref={ref} style={reduce ? undefined : { rotateX: rx, rotateY: ry }} className="relative">
        <div
          className="absolute -inset-px rounded-[1.4rem] bg-gradient-to-br from-brand-500/60 via-white/10 to-ai-500/60 opacity-70 blur-[1px]"
          aria-hidden="true"
        />
        <div className="relative rounded-[1.35rem] bg-surface-card p-6 shadow-2xl sm:p-9">
          <nav aria-label="Account" className="relative mb-7 grid grid-cols-2 rounded-xl bg-surface-sunken p-1">
            {TABS.map((t) => {
              const active = pathname === t.href;
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className="relative z-10 rounded-lg py-2 text-center text-sm font-medium"
                >
                  {active && (
                    <motion.span
                      layoutId="auth-tab"
                      className="absolute inset-0 -z-10 rounded-lg bg-surface-card shadow-card"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className={active ? "text-ink" : "text-ink-soft"}>{t.label}</span>
                </Link>
              );
            })}
          </nav>
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}
