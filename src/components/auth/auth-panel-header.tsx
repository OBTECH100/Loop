"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LoopMark } from "@/components/ui/wordmark";

const TABS = [
  { href: "/login", label: "Login" },
  { href: "/register", label: "Create Account" },
];

const COPY = {
  login: { title: "Welcome Back", sub: "Sign in to your account to continue" },
  register: { title: "Create your workspace", sub: "Two quick steps. You will be the admin and can add your team later." },
};

/**
 * Logo, heading and the Login / Create Account tabs. It lives in the shared auth layout, so the blue underline
 * slides between the two routes instead of re-appearing.
 */
export function AuthPanelHeader() {
  const pathname = usePathname();
  const mode = pathname.startsWith("/register") ? "register" : "login";
  return (
    <header className="text-center">
      <Link href="/" aria-label="LOOP home" className="inline-flex items-center gap-3 text-ink">
        <LoopMark size={46} />
        <span className="text-4xl font-bold tracking-tight">LOOP</span>
      </Link>
      <div className="mt-8 min-h-[5.5rem]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{COPY[mode].title}</h1>
            <p className="mx-auto mt-2 max-w-sm text-base text-ink-soft">{COPY[mode].sub}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <nav aria-label="Account" className="mt-6 grid grid-cols-2 border-b border-surface-line">
        {TABS.map((t) => {
          const active = pathname === t.href || (t.href === "/login" && mode === "login");
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`relative py-3.5 text-base font-semibold transition-colors sm:text-lg ${active ? "text-brand-600" : "text-ink-soft hover:text-ink"}`}
            >
              {t.label}
              {active && (
                <motion.span
                  layoutId="auth-underline"
                  className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-brand-600"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
