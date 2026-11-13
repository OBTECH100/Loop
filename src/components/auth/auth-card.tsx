"use client";

import { motion } from "framer-motion";

/** The centered card. It rises into place once and has a soft glow ring. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-md"
    >
      <div
        className="absolute -inset-px rounded-[1.4rem] bg-gradient-to-br from-brand-500/60 via-white/10 to-ai-500/60 opacity-70 blur-[1px]"
        aria-hidden="true"
      />
      <div className="relative rounded-[1.35rem] bg-surface-card p-6 shadow-2xl sm:p-9">{children}</div>
    </motion.div>
  );
}
