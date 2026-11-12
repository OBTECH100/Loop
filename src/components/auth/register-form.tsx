"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, BarChart3, Inbox, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { PasswordStrength, Shake, SuccessBurst } from "@/components/auth/auth-bits";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { registerSchema } from "@/lib/validations/auth";
import { cn } from "@/lib/utils";

const STEP1 = ["name", "email", "password", "confirm"];

export function RegisterForm() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [dir, setDir] = useState(1);
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "", workspaceName: "" });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const fe = (k: string) => fieldErrors[k]?.[0];

  function validate() {
    const parsed = registerSchema.safeParse({ name: v.name, email: v.email, password: v.password, workspaceName: v.workspaceName || "xx" });
    const errs: Record<string, string[]> = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
    if (v.password !== v.confirm) errs.confirm = ["Passwords do not match."];
    return errs;
  }
  function next(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    const first = Object.fromEntries(Object.entries(errs).filter(([k]) => STEP1.includes(k)));
    setFieldErrors(first);
    if (Object.keys(first).length) return;
    setDir(1);
    setStep(2);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (v.workspaceName.trim().length < 2) return setFieldErrors({ workspaceName: ["Enter a workspace name."] });
    setFieldErrors({});
    setBusy(true);
    try {
      await apiFetch("/api/auth/register", {
        method: "POST",
        body: { name: v.name, email: v.email, password: v.password, workspaceName: v.workspaceName },
      });
      const res = await signIn("credentials", { email: v.email, password: v.password, redirect: false });
      if (!res || res.error) throw new ClientApiError("Your workspace was created, but automatic login failed. Please log in.", 500);
      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1100);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
        if (err.fieldErrors && Object.keys(err.fieldErrors).some((k) => STEP1.includes(k))) {
          setDir(-1);
          setStep(1);
        }
      } else setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  if (done) return <SuccessBurst title="Workspace created" subtitle={`Setting up ${v.workspaceName}…`} />;

  const slide = {
    enter: (d: number) => ({ opacity: 0, x: d * 36 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => ({ opacity: 0, x: d * -36 }),
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Create your workspace</h1>
        <p className="mt-1.5 text-sm text-ink-soft">Two quick steps. You will be the admin and can add your team later.</p>
        <div className="mt-5 flex items-center gap-2" role="group" aria-label={`Step ${step} of 2`}>
          {[1, 2].map((n) => (
            <span key={n} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
              <motion.span
                className="block h-full rounded-full bg-brand-600"
                initial={false}
                animate={{ width: step >= n ? "100%" : "0%" }}
                transition={{ duration: 0.35 }}
              />
            </span>
          ))}
          <span className="ml-1 text-xs font-medium text-ink-soft">Step {step} of 2</span>
        </div>
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        {step === 1 ? (
          <motion.form
            key="s1"
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22 }}
            onSubmit={next}
            className="space-y-4"
            noValidate
          >
            <FormAlert message={error} />
            <Field label="Full name" htmlFor="name" error={fe("name")}>
              <input
                id="name"
                name="name"
                autoComplete="name"
                required
                value={v.name}
                onChange={set("name")}
                className={cn(inputClass, "h-11")}
              />
            </Field>
            <Field label="Work email" htmlFor="email" error={fe("email")}>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={v.email}
                onChange={set("email")}
                className={cn(inputClass, "h-11")}
              />
            </Field>
            <Field label="Password" htmlFor="password" error={fe("password")}>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                required
                invalid={!!fe("password")}
                value={v.password}
                onChange={set("password")}
                className="h-11"
              />
              <PasswordStrength value={v.password} />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={fe("confirm")}>
              <PasswordInput
                id="confirm"
                name="confirm"
                autoComplete="new-password"
                required
                invalid={!!fe("confirm")}
                value={v.confirm}
                onChange={set("confirm")}
                className="h-11"
              />
            </Field>
            <Button type="submit" size="lg" className="group w-full">
              Continue <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Button>
          </motion.form>
        ) : (
          <motion.form
            key="s2"
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22 }}
            onSubmit={submit}
            className="space-y-5"
            noValidate
          >
            <Shake trigger={error}>
              <FormAlert message={error} />
            </Shake>
            <Field
              label="Workspace name"
              htmlFor="workspaceName"
              error={fe("workspaceName")}
              hint="Usually your company or team name. You can change it later."
            >
              <input
                id="workspaceName"
                name="workspaceName"
                autoFocus
                required
                value={v.workspaceName}
                onChange={set("workspaceName")}
                className={cn(inputClass, "h-11")}
              />
            </Field>
            <ul className="space-y-2.5 rounded-xl bg-surface p-4 text-sm">
              {[
                [Inbox, "A private inbox for all your customer feedback"],
                [BarChart3, "Dashboards for sentiment, volume and themes"],
                [Sparkles, "Reports and Ask LOOP, ready when you are"],
              ].map(([Icon, text], i) => {
                const I = Icon as typeof Inbox;
                return (
                  <motion.li
                    key={String(text)}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.12 + i * 0.08 }}
                    className="flex items-center gap-3 text-ink-soft"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <I size={14} aria-hidden="true" />
                    </span>
                    {String(text)}
                  </motion.li>
                );
              })}
            </ul>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  setDir(-1);
                  setStep(1);
                }}
                disabled={busy}
                aria-label="Back to step 1"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </Button>
              <Button type="submit" size="lg" className="flex-1" loading={busy}>
                {busy ? "Creating workspace…" : "Create account"}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
