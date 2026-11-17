"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { FormAlert } from "@/components/ui/field";
import { AuthButton, AuthTextInput } from "@/components/auth/auth-fields";
import { MailFilled } from "@/components/auth/auth-icons";
import { FormStagger, Rise } from "@/components/auth/auth-bits";
import { buttonClass } from "@/components/ui/button-styles";
import { authButton } from "@/components/auth/auth-styles";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { forgotPasswordSchema } from "@/lib/validations/password";

/**
 * There is no email service behind LOOP yet, so this does not send a link. It asks the workspace admin, who sees the
 * request in Administration and can set a temporary password. The answer is the same whether or not the email exists.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) return setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
    setFieldError(undefined);
    setBusy(true);
    try {
      await apiFetch("/api/auth/forgot-password", { method: "POST", body: parsed.data });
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
        <h2 className="mt-4 text-lg font-semibold text-ink">Request sent</h2>
        <p className="mx-auto mt-1.5 max-w-[19rem] text-sm leading-relaxed text-ink-soft">
          If that email has an account, your workspace admin can now see the request and set a temporary password. Ask them to share it,
          then log in and change it in Settings.
        </p>
        <Link href="/login" className={buttonClass("primary", "lg", `mt-[calc(var(--s)*1.4)] ${authButton}`)}>
          Back to Log in
        </Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormStagger className="space-y-[var(--s)]">
        <Rise>
          <FormAlert message={error} />
        </Rise>
        <Rise>
          <AuthTextInput
            id="email"
            name="email"
            type="email"
            label="Email address"
            placeholder="Email address"
            icon={MailFilled}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError}
          />
        </Rise>
        <Rise>
          <AuthButton loading={busy} className="mt-[calc(var(--s)*0.5)]">
            {busy ? "Sending…" : "Continue"}
          </AuthButton>
        </Rise>
        <Rise>
          <p className="text-center text-sm text-ink-soft">
            Remembered it?{" "}
            <Link href="/login" className="font-semibold text-brand-600 hover:underline">
              Log in
            </Link>
          </p>
        </Rise>
      </FormStagger>
    </form>
  );
}
