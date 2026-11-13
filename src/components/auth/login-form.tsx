"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

const REMEMBER_KEY = "loop.remember-email";

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState("");
  const [forgot, setForgot] = useState(false);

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

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const em = String(form.get("email")).trim();
    const pw = String(form.get("password"));
    const fe: typeof fieldErrors = {};
    if (!/^\S+@\S+\.\S+$/.test(em)) fe.email = "Enter a valid email address.";
    if (!pw) fe.password = "Enter your password.";
    setFieldErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;

    setBusy(true);
    const res = await signIn("credentials", { email: em, password: pw, redirect: false });
    if (!res || res.error) {
      setBusy(false);
      return setError("Email or password is incorrect.");
    }
    try {
      if (remember) localStorage.setItem(REMEMBER_KEY, em);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch {
      /* ignore */
    }
    toast({ tone: "success", title: "Welcome back" });
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink-soft">Log in to your LOOP workspace.</p>
        </div>
        <FormAlert message={error} />
        <Field label="Email" htmlFor="email" error={fieldErrors.email}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!fieldErrors.email || undefined}
            className={inputClass}
          />
        </Field>
        <Field label="Password" htmlFor="password" error={fieldErrors.password}>
          <PasswordInput id="password" name="password" autoComplete="current-password" required invalid={!!fieldErrors.password} />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-ink-soft">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-surface-line accent-brand-600"
            />
            Remember me
          </label>
          <button type="button" onClick={() => setForgot(true)} className="font-medium text-brand-600 hover:underline">
            Forgot password?
          </button>
        </div>
        <Button type="submit" className="w-full" loading={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
        <p className="text-center text-sm text-ink-soft">
          New to LOOP?{" "}
          <Link href="/register" className="font-medium text-brand-600 hover:underline">
            Create a workspace
          </Link>
        </p>
      </form>
      <Dialog open={forgot} onClose={() => setForgot(false)} title="Reset your password" className="sm:max-w-md">
        <p className="text-sm text-ink-soft">
          Self-service password reset by email is not available yet. Ask a workspace admin to remove and re-add your account with a new
          temporary password from Administration.
        </p>
        <div className="mt-5 flex justify-end">
          <Button variant="secondary" onClick={() => setForgot(false)}>
            Got it
          </Button>
        </div>
      </Dialog>
    </>
  );
}
