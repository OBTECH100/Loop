"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * The Ask LOOP identity: a softly rotating gradient orb with a glassy core. It spins faster while LOOP is working.
 * Motion is switched off automatically for people who prefer reduced motion.
 */
export function AiOrb({ size = 32, thinking = false, className }: { size?: number; thinking?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size }} aria-hidden="true">
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{ background: "conic-gradient(from 0deg, #8B5CF6, #315BEA, #16A37A, #8B5CF6)" }}
        animate={{ rotate: 360 }}
        transition={{ duration: thinking ? 2.2 : 9, ease: "linear", repeat: Infinity }}
      />
      <motion.span
        className="absolute -inset-1 rounded-full bg-ai-500/30 blur-md"
        animate={{ opacity: thinking ? [0.5, 1, 0.5] : [0.35, 0.6, 0.35], scale: thinking ? [1, 1.15, 1] : 1 }}
        transition={{ duration: thinking ? 1.2 : 4, ease: "easeInOut", repeat: Infinity }}
      />
      <span className="absolute inset-[3px] rounded-full bg-surface-card/85 backdrop-blur-sm" />
      <span className="absolute inset-[30%] rounded-full bg-gradient-to-br from-ai-500 to-brand-600" />
    </span>
  );
}
