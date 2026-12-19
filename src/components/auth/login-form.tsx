"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
<<<<<<< HEAD
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { useHydrated } from "@/lib/use-hydrated";
=======
import { AnimatePresence, motion } from "framer-motion";
import { Mail, TriangleAlert } from "lucide-react";
import { FormAlert } from "@/components/ui/field";
import { safeRedirectPath } from "@/lib/redirect";
import { apiFetch } from "@/lib/client-api";
import { devCodeKey } from "@/lib/dev-code";
import { AuthButton, AuthPasswordInput, AuthTextInput } from "@/components/auth/auth-fields";
import { SocialRow } from "@/components/auth/auth-card";
import { FormStagger, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

const REMEMBER_KEY = "loop.remember-email";

/** `callbackUrl` is where the visitor was heading when the middleware sent them here; they land back on it after signing in. */
export function LoginForm({
  callbackUrl,
  googleEnabled = false,
  initialError = null,
  notice = null,
}: {
  callbackUrl?: string;
  googleEnabled?: boolean;
  initialError?: string | null;
  /** Green message, e.g. after a password reset. */
  notice?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
<<<<<<< HEAD
  const hydrated = useHydrated();
=======
  const [done, setDone] = useState(false);
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [caps, setCaps] = useState(false);
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  async function login(em: string, pw: string) {
    const fe: typeof fieldErrors = {};
    if (!/^\S+@\S+\.\S+$/.test(em)) fe.email = "Enter a valid email address.";
    if (!pw) fe.password = "Enter your password.";
    setFieldErrors(fe);
    setError(null);
<<<<<<< HEAD
    const form = new FormData(e.currentTarget);
    const res = await signIn("credentials", { email: String(form.get("email")), password: String(form.get("password")), redirect: false });
    setBusy(false);
    if (!res || res.error)
      return setError(
        res?.code === "rate_limited"
          ? "Too many failed attempts. Please wait about 15 minutes and try again."
          : "Email or password is incorrect.",
      );
    router.push("/dashboard");
    router.refresh();
=======
    if (Object.keys(fe).length) return;

    setBusy(true);
    const res = await signIn("credentials", { email: em, password: pw, redirect: false });
    if (!res || res.error) {
      setBusy(false);
      if (res?.code === "email_not_verified") {
        // Right password, but the address was never confirmed: send a fresh code and continue on the verification page.
        const target = em.trim().toLowerCase();
        try {
          const sent = await apiFetch<{ devCode?: string }>("/api/auth/resend-verification", { method: "POST", body: { email: target } });
          if (sent?.devCode) sessionStorage.setItem(devCodeKey(target), sent.devCode); // local development only
        } catch {
          /* the verification page offers "Resend code" */
        }
        router.push(`/verify-email?email=${encodeURIComponent(target)}`);
        return;
      }
      // `code` is set by the server when sign-in is paused after too many wrong guesses.
      return setError(
        res?.code === "rate_limited"
          ? "Too many failed attempts. Sign-in is paused for a few minutes. If you have forgotten your password, use “Forgot password?”."
          : "Email or password is incorrect.",
      );
    }
    try {
      if (remember) localStorage.setItem(REMEMBER_KEY, em);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      /* ignore */
    }
    setDone(true);
    setTimeout(() => {
      router.push(safeRedirectPath(callbackUrl, window.location.host));
      router.refresh();
    }, 900);
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  }

  if (done) return <SuccessBurst title="Welcome back" subtitle="Taking you to your dashboard…" />;

  return (
<<<<<<< HEAD
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold text-ink">Log in to LOOP</h1>
        <p className="mt-1 text-sm text-ink-soft">Welcome back. Enter your work email and password.</p>
      </div>
      <FormAlert message={error} />
      <Field label="Email" htmlFor="email">
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Password" htmlFor="password">
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      <Button type="submit" className="w-full" disabled={busy || !hydrated}>
        {busy ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-ink-soft">
        New to LOOP?{" "}
        <Link href="/register" className="font-medium text-brand-600 hover:underline">
          Create a workspace
        </Link>
      </p>
    </form>
=======
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          login(email.trim(), password);
        }}
        noValidate
      >
        <FormStagger className="space-y-5">
          <Rise>
            <Shake trigger={error}>
              <FormAlert message={error} />
            </Shake>
            {!error && <FormAlert message={notice} tone="success" />}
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
              error={fieldErrors.email}
            />
          </Rise>
          <Rise>
            <div onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}>
              <AuthPasswordInput
                id="password"
                name="password"
                label="Password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                action={
                  <Link
                    href="/forgot-password"
                    className="text-[13px] font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline"
                  >
                    Forgot password?
                  </Link>
                }
              />
            </div>
            <AnimatePresence>
              {caps && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-1.5 overflow-hidden pt-1.5 text-xs font-medium text-neutral-700"
                >
                  <TriangleAlert size={13} aria-hidden="true" /> Caps Lock is on
                </motion.p>
              )}
            </AnimatePresence>
          </Rise>
          <Rise>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-surface-line accent-brand-600"
              />
              Remember me
            </label>
          </Rise>
          <Rise>
            <AuthButton loading={busy}>{busy ? "Signing in…" : "Sign in"}</AuthButton>
          </Rise>
        </FormStagger>
      </form>
      <SocialRow googleEnabled={googleEnabled} callbackUrl={callbackUrl} />
    </>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}
