"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, MessageSquareQuote, Smile } from "lucide-react";
import { ProductPreview } from "@/components/marketing/product-preview";
import { Tilt } from "@/components/ui/tilt";

/**
 * The hero artwork: an open loop that draws itself around the product preview, with three
 * floating notes. Everything shown is illustrative sample content, and the page says so.
 */
export function HeroVisual() {
  return (
    <div className="relative mx-auto max-w-4xl">
      <svg
        viewBox="0 0 800 520"
        className="pointer-events-none absolute -inset-x-10 -inset-y-12 h-[calc(100%+6rem)] w-[calc(100%+5rem)] text-brand-500"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        <motion.path
          d="M 760 130 C 800 330, 640 500, 400 505 C 150 510, 10 380, 30 230 C 45 90, 200 18, 400 14"
          fill="none"
          stroke="url(#hv-g)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="2 7"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 0.8 }}
          transition={{ duration: 2.2, ease: "easeInOut", delay: 0.4 }}
        />
        <defs>
          <linearGradient id="hv-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4B73F0" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <motion.circle
          cx="400"
          cy="14"
          r="6"
          fill="#4B73F0"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 2.5, type: "spring" }}
        />
      </svg>

      <Tilt>
        <ProductPreview />
      </Tilt>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 1.0, duration: 0.5 }}
        className="absolute -left-3 top-16 hidden w-52 sm:block md:-left-12"
      >
        <div className="animate-float rounded-xl border border-surface-line bg-surface-card p-3 shadow-pop">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
            <MessageSquareQuote size={13} className="text-ai-500" aria-hidden="true" /> New theme found
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">Billing issues</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-negative-700">
            <ArrowUpRight size={13} aria-hidden="true" /> 24% vs last week
          </p>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 1.25, duration: 0.5 }}
        className="absolute -right-3 top-1/3 hidden w-48 sm:block md:-right-10"
      >
        <div className="animate-float-slow rounded-xl border border-surface-line bg-surface-card p-3 shadow-pop">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
            <Smile size={13} className="text-positive-500" aria-hidden="true" /> Sentiment
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">+6 points</p>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-surface-sunken">
            <span className="w-[58%] bg-positive-500" />
            <span className="w-[21%] bg-neutral-500" />
            <span className="w-[21%] bg-negative-500" />
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 1.5, duration: 0.5 }}
        className="absolute -bottom-6 left-1/4 hidden w-64 sm:block"
      >
        <div className="animate-float rounded-xl border border-ai-500/30 bg-surface-card p-3 shadow-pop">
          <p className="text-[11px] font-medium text-ai-700">Ask LOOP</p>
          <p className="mt-1 text-sm text-ink">What are customers complaining about most?</p>
        </div>
      </motion.div>
    </div>
  );
}
