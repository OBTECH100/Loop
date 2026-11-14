"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Mail, TriangleAlert, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/field";
import { AuthPasswordInput, AuthTextInput } from "@/components/auth/auth-fields";
import { FormStagger, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";

const REMEMBER_KEY = "loop.remember-email";
// Development shortcuts for the accounts created by `npm run db:seed`. Only rendered outside production.
const DEMO = [
  { label: "Admin", email: "admin@demo.loop.test", password: "Demo-Admin-2026" },
  { label: "Analyst", email: "analyst@demo.loop.test", password: "Demo-Analyst-2026" },
  { label: "Viewer", email: "viewer@demo.loop.test", password: "Demo-Viewer-2026" },
];

function GoogleG() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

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
        <FormStagger className="space-y-4">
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
            <AuthTextInput
              id="email"
              name="email"
              type="email"
              label="Email address"
              placeholder="Email address"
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
                placeholder="Password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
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
          <Rise className="flex items-center justify-between text-sm">
            <label className="flex cursor-pointer items-center gap-2.5 text-[15px] text-ink">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-5 w-5 rounded-md border-surface-line accent-brand-600"
              />
              Remember me
            </label>
            <button type="button" onClick={() => setForgot(true)} className="text-[15px] font-medium text-brand-600 hover:underline">
              Forgot password?
            </button>
          </Rise>
          <Rise>
            <Button
              type="submit"
              size="lg"
              className="group h-14 w-full rounded-xl bg-gradient-to-b from-[#3B6BFF] to-[#2751E0] text-lg shadow-[0_10px_24px_-8px_rgba(49,91,234,0.7)] hover:from-[#4A78FF] hover:to-[#2F58E8]"
              loading={busy}
            >
              {busy ? (
                "Signing in…"
              ) : (
                <>
                  Sign In <ArrowRight size={20} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </>
              )}
            </Button>
          </Rise>
          <Rise>
            <div className="flex items-center gap-4 text-sm text-ink-soft" role="separator">
              <span className="h-px flex-1 bg-surface-line" />
              or continue with
              <span className="h-px flex-1 bg-surface-line" />
            </div>
          </Rise>
          <Rise>
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Google sign-in is not set up yet"
              className="flex h-14 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border border-surface-line bg-surface-card text-[17px] font-medium text-ink opacity-75"
            >
              <GoogleG />
              Continue with Google
              <span className="rounded-full bg-surface-sunken px-2 py-0.5 text-[11px] font-medium text-ink-soft">Coming soon</span>
            </button>
          </Rise>
          <Rise>
            <p className="text-center text-base text-ink">
              Don’t have an account?{" "}
              <Link href="/register" className="font-semibold text-brand-600 hover:underline">
                Create account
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
