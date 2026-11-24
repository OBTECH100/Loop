"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { MailCheck } from "lucide-react";
import { buttonClass } from "@/components/ui/button-styles";
import { authButton } from "@/components/auth/auth-styles";
import { apiFetch, ClientApiError } from "@/lib/client-api";

/** "Send the confirmation email again" with its own feedback. Used by the sign-up panel and the sign-in screen. */
export function useResendVerification(email: string) {
  const [state, setState] = useState<{ busy: boolean; message: string | null; devUrl: string | null; failed: boolean }>({
    busy: false,
    message: null,
    devUrl: null,
    failed: false,
  });
  async function resend() {
    setState({ busy: true, message: null, devUrl: null, failed: false });
    try {
      const res = await apiFetch<{ devVerifyUrl?: string }>("/api/auth/resend-verification", { method: "POST", body: { email } });
      setState({ busy: false, message: "If that address still needs confirming, we’ve sent a new link.", devUrl: res?.devVerifyUrl ?? null, failed: false });
    } catch (err) {
      setState({ busy: false, message: err instanceof ClientApiError ? err.message : "Could not reach the server. Try again.", devUrl: null, failed: true });
    }
  }
  return { ...state, resend };
}

export function DevLink({ url }: { url: string }) {
  return (
    <div className="mx-auto mt-4 max-w-[19rem] rounded-lg border border-neutral-200 bg-surface-sunken p-3 text-left text-xs leading-relaxed text-ink-soft">
      <p className="font-semibold text-ink">Development mode</p>
      <p className="mt-1">No email server is set up here, so use this link instead. It is only shown while running locally.</p>
      <a href={url} className="mt-2 block break-all font-medium text-brand-600 hover:underline">
        Confirm my email
      </a>
    </div>
  );
}

/** Shown right after sign-up when a confirmed email is required: the account exists but cannot sign in yet. */
export function VerifyPending({ email, emailSent, devUrl }: { email: string; emailSent: boolean; devUrl?: string | null }) {
  const again = useResendVerification(email);
  const link = again.devUrl ?? devUrl ?? null;
  return (
    <div role="status" className="text-center">
      <motion.span
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 16 }}
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-positive-50 text-positive-700"
      >
        <MailCheck size={28} aria-hidden="true" />
      </motion.span>
      <h2 className="mt-4 text-lg font-semibold text-ink">Check your email</h2>
      <p className="mx-auto mt-1.5 max-w-[19rem] text-sm leading-relaxed text-ink-soft">
        {emailSent || link
          ? `Your account is ready. We sent a confirmation link to ${email}. Open it to finish, then sign in. It expires in 24 hours; check spam if it doesn’t arrive.`
          : `Your account is ready, but we couldn’t send the confirmation email just now. Use the button below to try again.`}
      </p>
      {link && <DevLink url={link} />}
      {again.message && (
        <p role={again.failed ? "alert" : "status"} className={`mx-auto mt-3 max-w-[19rem] text-sm ${again.failed ? "text-negative-700" : "text-positive-700"}`}>
          {again.message}
        </p>
      )}
      <button type="button" onClick={again.resend} disabled={again.busy} className="mt-4 text-sm font-medium text-brand-600 hover:underline disabled:opacity-60">
        {again.busy ? "Sending…" : "Resend the email"}
      </button>
      <Link href="/login" className={buttonClass("primary", "lg", `mt-5 ${authButton}`)}>
        Go to sign in
      </Link>
    </div>
  );
}
