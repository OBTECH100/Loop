"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { FormAlert } from "@/components/ui/field";
import { AuthButton, AuthTextInput } from "@/components/auth/auth-fields";
import { Mail } from "lucide-react";
import { FormStagger, Rise } from "@/components/auth/auth-bits";
import { buttonClass } from "@/components/ui/button-styles";
import { authButton } from "@/components/auth/auth-styles";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { forgotPasswordSchema } from "@/lib/validations/password";

/**
 * With an email service configured (SMTP_* settings) this emails a one-hour reset link. Without one it asks the workspace
 * admin, who sees the request in Administration and can set a temporary password. The answer is the same whether or not
 * the email has an account. In local development only, the server also hands back the link so it can be tried without email.
 */
export function ForgotPasswordForm({ emailEnabled = false }: { emailEnabled?: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [devUrl, setDevUrl] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
    setFieldError(undefined);
    setBusy(true);
    try {
      const res = await apiFetch<{ devResetUrl?: string }>("/api/auth/forgot-password", { method: "POST", body: parsed.data });
      setDevUrl(res?.devResetUrl ?? null);
      setSent(true);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div role="status" className="text-center">
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 16 }}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-positive-50 text-positive-700"
        >
          <Check size={28} aria-hidden="true" />
        </motion.span>
        <h2 className="mt-4 text-lg font-semibold text-ink">{emailEnabled ? "Check your email" : "Request sent"}</h2>
        <p className="mx-auto mt-1.5 max-w-[19rem] text-sm leading-relaxed text-ink-soft">
          {emailEnabled
            ? "If that email has an account, we’ve sent a link to reset your password. It works once and expires in an hour. Check your spam folder if it doesn’t arrive."
            : "If that email has an account, your workspace admin can now see the request and set a temporary password. Ask them to share it, then log in and change it in Settings."}
        </p>
        {devUrl && (
          <div className="mx-auto mt-4 max-w-[19rem] rounded-lg border border-neutral-200 bg-surface-sunken p-3 text-left text-xs leading-relaxed text-ink-soft">
            <p className="font-semibold text-ink">Development mode</p>
            <p className="mt-1">No email server is set up here, so use this link instead. It is only shown while running locally.</p>
            <a href={devUrl} className="mt-2 block break-all font-medium text-brand-600 hover:underline">
              Choose a new password
            </a>
          </div>
        )}
        <Link href="/login" className={buttonClass("primary", "lg", `mt-6 ${authButton}`)}>
          Back to sign in
        </Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormStagger className="space-y-5">
        <Rise>
          <FormAlert message={error} />
        </Rise>
        <Rise>
          <AuthTextInput
            id="email"
            name="email"
            type="email"
            label="Email address"
            placeholder="you@company.com"
            icon={Mail}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError}
          />
        </Rise>
        <Rise>
          <AuthButton loading={busy}>{busy ? "Sending…" : emailEnabled ? "Send reset link" : "Send request"}</AuthButton>
        </Rise>
      </FormStagger>
    </form>
  );
}
