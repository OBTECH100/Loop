"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { FormAlert } from "@/components/ui/field";
import { SuccessBurst } from "@/components/auth/auth-bits";
import { OtpInput } from "@/components/auth/otp-input";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { devCodeKey } from "@/lib/dev-code";

const COOLDOWN = 30; // seconds between "resend" taps; the server enforces the same gap

const MESSAGES: Record<string, string> = {
  invalid_code: "That code isn’t right. Check the email and try again.",
  code_expired: "That code has expired. Tap “Resend code” to get a new one.",
  too_many_attempts: "Too many wrong codes. Tap “Resend code” to get a new one.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
};

/**
 * The page people land on after signing up (or after trying to sign in before confirming). They enter the 6-digit code from
 * their email; the right code confirms the address AND signs them in, so they arrive on the dashboard.
 */
export function VerifyEmailForm({ email, emailFailed = false }: { email: string; emailFailed?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(emailFailed ? "We couldn’t send the email just now. Tap “Resend code” to try again." : null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [wait, setWait] = useState(emailFailed ? 0 : COOLDOWN);
  const [resending, setResending] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const submitting = useRef(false);

  // Local development only: the server hands the code back when there is no email server, and the sign-up screen keeps it
  // here for this tab so it can be shown. It is never present in production.
  useEffect(() => {
    try {
      setDevCode(sessionStorage.getItem(devCodeKey(email)));
    } catch {
      /* storage unavailable */
    }
  }, [email]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = useCallback(
    async (value: string) => {
      if (submitting.current) return;
      submitting.current = true;
      setBusy(true);
      setError(null);
      const res = await signIn("email-code", { email, code: value, redirect: false });
      if (!res || res.error) {
        setError((res?.code && MESSAGES[res.code]) || "That code didn’t work. Please try again.");
        setCode("");
        setBusy(false);
        submitting.current = false;
        return;
      }
      try {
        sessionStorage.removeItem(devCodeKey(email));
      } catch {
        /* ignore */
      }
      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1000);
    },
    [email, router],
  );

  // Sends itself as soon as the sixth digit is in.
  useEffect(() => {
    if (code.length === 6 && !busy && !done) void submit(code);
  }, [code, busy, done, submit]);

  async function resend() {
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ devCode?: string }>("/api/auth/resend-verification", { method: "POST", body: { email } });
      if (res?.devCode) {
        setDevCode(res.devCode);
        try {
          sessionStorage.setItem(devCodeKey(email), res.devCode);
        } catch {
          /* ignore */
        }
      }
      setNotice("If this address still needs confirming, a new code is on its way.");
      setWait(COOLDOWN);
      setCode("");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Could not reach the server. Try again.");
    } finally {
      setResending(false);
    }
  }

  if (done) return <SuccessBurst title="Email verified" subtitle="Taking you to your dashboard…" />;

  return (
    <div>
      <div className="space-y-4">
        <FormAlert message={error} />
        {!error && <FormAlert message={notice} tone="success" />}
        <OtpInput value={code} onChange={setCode} disabled={busy} invalid={!!error} autoFocus />
      </div>

      {devCode && (
        <div className="mx-auto mt-5 max-w-[19rem] rounded-lg border border-neutral-200 bg-surface-sunken p-3 text-center text-xs leading-relaxed text-ink-soft">
          <p className="font-semibold text-ink">Development mode</p>
          <p className="mt-1">Shown here because no email server is set up (or sending failed; see the terminal). It never appears in production.</p>
          <p className="mt-2 text-2xl font-bold tracking-[0.3em] text-ink" aria-label={`Your code is ${devCode.split("").join(" ")}`}>
            {devCode}
          </p>
        </div>
      )}

      <p className="mt-6 text-center text-sm text-ink-soft">
        Didn’t get it? Check spam, or{" "}
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0 || resending || busy}
          className="font-medium text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-ink-faint disabled:no-underline"
        >
          {resending ? "Sending…" : wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
        </button>
      </p>
      {busy && (
        <p role="status" className="mt-3 text-center text-sm text-ink-soft">
          Checking…
        </p>
      )}
    </div>
  );
}
