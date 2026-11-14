"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, TriangleAlert, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { FormStagger, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";
import { cn } from "@/lib/utils";

const REMEMBER_KEY = "loop.remember-email";
// Development shortcuts for the accounts created by `npm run db:seed`. Only rendered outside production.
const DEMO = [
  { label: "Admin", email: "admin@demo.loop.test", password: "Demo-Admin-2026" },
  { label: "Analyst", email: "analyst@demo.loop.test", password: "Demo-Analyst-2026" },
  { label: "Viewer", email: "viewer@demo.loop.test", password: "Demo-Viewer-2026" },
];

export function LoginForm({ showDemo = false }: { showDemo?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [caps, setCaps] = useState(false);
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

  async function login(em: string, pw: string) {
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
    setDone(true);
    setTimeout(() => {
      router.push("/dashboard");
      router.refresh();
    }, 900);
  }

  if (done) return <SuccessBurst title="Welcome back" subtitle="Taking you to your dashboard…" />;

  return (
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
            <h1 className="text-3xl font-semibold tracking-tight text-ink">Welcome back</h1>
            <p className="mt-1.5 text-sm text-ink-soft">Log in to see what your customers are saying.</p>
          </Rise>

          {showDemo && (
            <Rise>
              <div className="rounded-xl border border-dashed border-ai-500/40 bg-ai-50/60 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ai-700">
                  <Wand2 size={13} aria-hidden="true" /> Try a demo account{" "}
                  <span className="font-normal text-ink-faint">(development only)</span>
                </p>
                <div className="flex gap-2">
                  {DEMO.map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEmail(d.email);
                        setPassword(d.password);
                        login(d.email, d.password);
                      }}
                      className="flex-1 rounded-lg border border-surface-line bg-white py-1.5 text-xs font-medium text-ink transition hover:-translate-y-0.5 hover:border-ai-500/50 hover:shadow-card disabled:opacity-50"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </Rise>
          )}

          <Rise>
            <Shake trigger={error}>
              <FormAlert message={error} />
            </Shake>
          </Rise>
          <Rise>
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
                className={cn(inputClass, "h-11", fieldErrors.email && "border-negative-500")}
              />
            </Field>
          </Rise>
          <Rise>
            <Field label="Password" htmlFor="password" error={fieldErrors.password}>
              <div onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}>
                <PasswordInput
                  id="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  invalid={!!fieldErrors.password}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11"
                />
              </div>
              <AnimatePresence>
                {caps && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-1.5 overflow-hidden pt-1 text-xs font-medium text-neutral-700"
                  >
                    <TriangleAlert size={13} aria-hidden="true" /> Caps Lock is on
                  </motion.p>
                )}
              </AnimatePresence>
            </Field>
          </Rise>
          <Rise className="flex items-center justify-between text-sm">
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
          </Rise>
          <Rise>
            <Button type="submit" size="lg" className="group w-full" loading={busy}>
              {busy ? (
                "Logging in…"
              ) : (
                <>
                  Log in <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </>
              )}
            </Button>
          </Rise>
          <Rise>
            <p className="text-center text-sm text-ink-soft">
              New to LOOP?{" "}
              <Link href="/register" className="font-medium text-brand-600 hover:underline">
                Create a workspace
              </Link>
            </p>
          </Rise>
        </FormStagger>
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
