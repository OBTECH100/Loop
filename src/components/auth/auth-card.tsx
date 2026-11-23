"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { signIn } from "next-auth/react";
import { AppleIcon, FacebookIcon, GoogleIcon } from "@/components/auth/auth-icons";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { safeRedirectPath } from "@/lib/redirect";

/** The white card every auth screen sits in: centred title and description, then the form. */
export function AuthCard({
  title,
  description,
  wide = false,
  children,
}: {
  title: string;
  description: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "mx-auto w-full rounded-2xl border border-surface-line bg-surface-card p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_16px_40px_-16px_rgba(16,24,40,0.14)] sm:p-8",
        wide ? "max-w-[560px]" : "max-w-[420px]",
      )}
    >
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mx-auto mt-1.5 max-w-[22rem] text-sm leading-relaxed text-ink-soft">{description}</p>
      </div>
      <div className="mt-7">{children}</div>
    </motion.div>
  );
}

/** The line under the card that links to the other screen. */
export function AuthFooter({ children }: { children: React.ReactNode }) {
  return <p className="text-center text-sm text-ink-soft">{children}</p>;
}

const OTHERS = [
  { name: "Facebook", icon: <FacebookIcon size={18} className="text-[#1877F2]" /> },
  { name: "Apple", icon: <AppleIcon size={18} className="text-ink" /> },
];

const socialButton =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-surface-line bg-surface-card text-sm font-medium text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition";

/**
 * "Or continue with". Google is live when the server has its keys (`googleEnabled`); it signs in, or creates a workspace on
 * first use. Facebook and Apple have no provider connected, so they stay muted and say so when pressed.
 * The row hides itself on short screens so the form never needs scrolling.
 */
export function SocialRow({ googleEnabled = false, callbackUrl }: { googleEnabled?: boolean; callbackUrl?: string }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const comingSoon = (name: string) =>
    toast({ tone: "info", title: `${name} sign-in isn’t available yet`, description: "Please use your email and password for now." });

  function google() {
    setBusy(true);
    // Full-page redirect to Google and back; Auth.js then lands on `callbackUrl`.
    signIn("google", { callbackUrl: safeRedirectPath(callbackUrl, window.location.host) }).catch(() => {
      setBusy(false);
      toast({ tone: "error", title: "Google sign-in failed to start", description: "Check your connection and try again." });
    });
  }

  return (
    <div className="mt-6 [@media(max-height:700px)]:hidden">
      <div className="flex items-center gap-3 text-xs text-ink-faint" role="separator">
        <span className="h-px flex-1 bg-surface-line" />
        Or continue with
        <span className="h-px flex-1 bg-surface-line" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {googleEnabled ? (
          <button
            type="button"
            onClick={google}
            disabled={busy}
            aria-label="Continue with Google"
            className={cn(socialButton, "hover:bg-surface-sunken disabled:opacity-60")}
          >
            <GoogleIcon size={18} />
            <span className="hidden sm:inline">{busy ? "Opening…" : "Google"}</span>
          </button>
        ) : (
          <button
            type="button"
            aria-disabled="true"
            aria-label="Continue with Google (coming soon)"
            title="Google sign-in is not set up on this server"
            onClick={() => comingSoon("Google")}
            className={cn(socialButton, "cursor-not-allowed opacity-70 hover:bg-surface-sunken hover:opacity-90")}
          >
            <GoogleIcon size={18} />
            <span className="hidden sm:inline">Google</span>
          </button>
        )}
        {OTHERS.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-disabled="true"
            aria-label={`Continue with ${s.name} (coming soon)`}
            title={`${s.name} sign-in is coming soon`}
            onClick={() => comingSoon(s.name)}
            className={cn(socialButton, "cursor-not-allowed opacity-70 hover:bg-surface-sunken hover:opacity-90")}
          >
            {s.icon}
            <span className="hidden sm:inline">{s.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
