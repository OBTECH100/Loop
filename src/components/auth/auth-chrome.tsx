"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme";
import { Wordmark } from "@/components/ui/wordmark";

const WORDS = ["customers", "feedback", "themes", "trends", "sentiment"];

/** Top bar (back to home, theme switch) and the logo with a rotating headline word. */
export function AuthChrome() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % WORDS.length), 2400);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    <>
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft size={15} aria-hidden="true" /> Home
        </Link>
        <ThemeToggle className="rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white" />
      </div>
      <div className="mb-7 flex flex-col items-center text-center">
        <Wordmark light />
        <p className="mt-3 text-sm text-white/70">
          Understand your{" "}
          <span className="relative inline-block h-[1.3em] min-w-[5.5rem] overflow-hidden align-bottom font-medium text-white">
            <AnimatePresence mode="wait">
              <motion.span
                key={WORDS[i]}
                initial={{ y: "100%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: "-100%", opacity: 0 }}
                transition={{ duration: 0.28 }}
                className="absolute inset-x-0 text-left"
              >
                {WORDS[i]}
              </motion.span>
            </AnimatePresence>
          </span>
        </p>
      </div>
    </>
  );
}
