"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, MessageSquareQuote, Smile } from "lucide-react";
import { ProductPreview } from "@/components/marketing/product-preview";

/**
 * The hero artwork: the product preview in a quiet frame, with three small notes beside it.
 * Everything shown is illustrative sample content, and the page says so.
 */
export function HeroVisual() {
  return (
    <div className="relative mx-auto max-w-4xl">
      <div className="rounded-2xl border border-surface-line bg-surface-card/60 p-2 shadow-pop">
        <ProductPreview />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 1.0, duration: 0.5 }}
        className="absolute -left-3 top-16 hidden w-52 lg:-left-12 lg:block"
      >
        <div className="rounded-xl border border-surface-line bg-surface-card p-3 shadow-pop">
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
        className="absolute -right-3 top-1/3 hidden w-48 lg:-right-10 lg:block"
      >
        <div className="rounded-xl border border-surface-line bg-surface-card p-3 shadow-pop">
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
        <div className="rounded-xl border border-ai-500/30 bg-surface-card p-3 shadow-pop">
          <p className="text-[11px] font-medium text-ai-700">Ask LOOP</p>
          <p className="mt-1 text-sm text-ink">What are customers complaining about most?</p>
        </div>
      </motion.div>
    </div>
  );
}
