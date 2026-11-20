"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Ellipsis } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/components/layout/nav";

const TABS = ["/dashboard", "/inbox", "/ask-loop", "/themes"];

/** Thumb-reach navigation on phones. Everything else lives behind "More". */
export function MobileTabBar({ items, onMore, pathname }: { items: NavItem[]; onMore: () => void; pathname: string }) {
  const tabs = TABS.map((h) => items.find((i) => i.href === h)).filter((i): i is NavItem => !!i);
  return (
    <nav
      data-app-chrome
      aria-label="Quick navigation"
      className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-2xl border border-surface-line bg-surface-card/90 p-1.5 shadow-pop backdrop-blur-md lg:hidden [@media(max-height:500px)]:bottom-2 [@media(max-height:500px)]:p-1"
      style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      {tabs.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
              active ? "text-brand-600" : "text-ink-soft",
            )}
          >
            {active && (
              <motion.span
                layoutId="tab-pill"
                className="absolute inset-0 rounded-xl bg-brand-50"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <Icon size={20} aria-hidden="true" className={cn("relative", t.ai && !active && "text-ai-500")} />
            <span className="relative [@media(max-height:500px)]:sr-only">{t.label.replace("Feedback ", "")}</span>
          </Link>
        );
      })}
      <button
        onClick={onMore}
        className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-ink-soft"
      >
        <Ellipsis size={20} aria-hidden="true" />
        <span className="[@media(max-height:500px)]:sr-only">More</span>
      </button>
    </nav>
  );
}
