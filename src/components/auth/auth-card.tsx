"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { AppleIcon, FacebookIcon, GoogleIcon } from "@/components/auth/auth-icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/**
 * The single, narrow card every auth screen uses: back button, centred title and description, then the form.
 * Spacing is one variable (--s) that grows with the screen height: roomy on tall screens, tighter on short ones,
 * so there is always breathing room and never a need to scroll.
 */
export function AuthCard({
  title,
  description,
  backHref,
  children,
}: {
  title: string;
  description: string;
  backHref: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      style={{ "--s": "clamp(11px, 2.5vh, 26px)" } as React.CSSProperties}
      className="w-full max-w-[390px] rounded-[2rem] bg-surface px-7 pb-8 pt-6 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_34px_70px_-32px_rgba(16,24,40,0.45)] ring-1 ring-white/70 dark:ring-surface-line/70"
    >
      <Link
        href={backHref}
        aria-label="Go back"
        className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-card text-ink shadow-[0_2px_8px_rgba(16,24,40,0.1)] transition hover:-translate-x-0.5 hover:shadow-[0_4px_12px_rgba(16,24,40,0.14)]"
      >
        <ChevronLeft size={22} aria-hidden="true" />
      </Link>
      <div className="mt-[calc(var(--s)*1.1)] text-center">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
        <p className="mx-auto mt-2.5 max-w-[19rem] text-sm leading-relaxed text-ink-soft">{description}</p>
      </div>
      <div className="mt-[calc(var(--s)*1.7)]">{children}</div>
    </motion.div>
  );
}

const SOCIAL = [
  { name: "Facebook", icon: <FacebookIcon size={20} className="text-ink" /> },
  { name: "Google", icon: <GoogleIcon size={20} /> },
  { name: "Apple", icon: <AppleIcon size={20} className="text-ink" /> },
];

/**
 * "Or Continue With Account". No social sign-in provider is connected yet, so the buttons look muted and, when
 * pressed, say so. The row hides itself on screens too short to show it comfortably.
 */
export function SocialRow({ hideBelow = "short" }: { hideBelow?: "short" | "medium" }) {
  const { toast } = useToast();
  return (
    <div
      className={cn(
        "mt-[calc(var(--s)*1.5)]",
        hideBelow === "medium" ? "[@media(max-height:860px)]:hidden" : "[@media(max-height:640px)]:hidden",
      )}
    >
      <div className="border-t border-surface-line" />
      <p className="mt-[calc(var(--s)*1.1)] text-center text-[13px] text-ink-soft">Or Continue With Account</p>
      <div className="mt-[var(--s)] flex justify-center gap-4">
        {SOCIAL.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-disabled="true"
            aria-label={`Continue with ${s.name} (coming soon)`}
            title={`${s.name} sign-in is coming soon`}
            onClick={() =>
              toast({
                tone: "info",
                title: `${s.name} sign-in isn’t available yet`,
                description: "Please use your email and password for now.",
              })
            }
            className="flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-surface-card opacity-70 shadow-[0_2px_8px_rgba(16,24,40,0.1)] transition hover:opacity-90"
          >
            {s.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
