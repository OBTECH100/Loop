"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { TriangleAlert } from "lucide-react";
import { FormAlert } from "@/components/ui/field";
import { AuthButton, AuthPasswordInput, AuthTextInput } from "@/components/auth/auth-fields";
import { LockFilled, MailFilled } from "@/components/auth/auth-icons";
import { SocialRow } from "@/components/auth/auth-card";
import { FormStagger, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";

const REMEMBER_KEY = "loop.remember-email";
export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [caps, setCaps] = useState(false);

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
        <FormStagger className="space-y-[var(--s)]">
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
              icon={MailFilled}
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
                icon={LockFilled}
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
                  className="flex items-center gap-1.5 overflow-hidden px-4 pt-1.5 text-xs font-medium text-neutral-700"
                >
                  <TriangleAlert size={13} aria-hidden="true" /> Caps Lock is on
                </motion.p>
              )}
            </AnimatePresence>
          </Rise>
          <Rise className="flex items-center justify-between px-1 text-[13px]">
            <label className="flex cursor-pointer items-center gap-2 text-ink">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-surface-line accent-brand-600"
              />
              Remember me
            </label>
            <Link href="/forgot-password" className="font-medium text-ink transition-colors hover:text-brand-600">
              Forgot Password
            </Link>
          </Rise>
          <Rise>
            <AuthButton loading={busy} className="mt-[calc(var(--s)*0.5)]">
              {busy ? "Signing in…" : "Login"}
            </AuthButton>
          </Rise>
          <Rise>
            <p className="text-center text-sm text-ink-soft">
              Don’t have an account?{" "}
              <Link href="/register" className="font-semibold text-brand-600 hover:underline">
                Sign Up here
              </Link>
            </p>
          </Rise>
        </FormStagger>
      </form>
      <SocialRow />
    </>
  );
}
