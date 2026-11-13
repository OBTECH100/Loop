"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, BarChart3, Check, Copy, Inbox, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { PasswordStrength, Shake, SuccessBurst } from "@/components/auth/auth-bits";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { registerSchema } from "@/lib/validations/auth";
import { cn } from "@/lib/utils";

const STEP1 = ["name", "email", "password", "confirm"];
const FREE = new Set(["gmail", "yahoo", "hotmail", "outlook", "icloud", "proton", "protonmail", "live", "aol", "gmx"]);
const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "hotmial.com": "hotmail.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "outlok.com": "outlook.com",
};

/** Suggests a fix when the email domain looks like a common typo. */
function emailFix(email: string) {
  const [local, domain] = email.trim().toLowerCase().split("@");
  return local && domain && TYPOS[domain] ? `${local}@${TYPOS[domain]}` : null;
}
/** A random password that always satisfies the rules, from the browser's secure random source. */
function generatePassword(len = 16) {
  const sets = ["abcdefghjkmnpqrstuvwxyz", "ABCDEFGHJKMNPQRSTUVWXYZ", "23456789", "!@#$%&*?"];
  const all = sets.join("");
  const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % n;
  const chars = sets.map((st) => st[rnd(st.length)]!);
  while (chars.length < len) chars.push(all[rnd(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}
function workspaceIdeas(name: string, email: string) {
  const ideas: string[] = [];
  const domain = email.split("@")[1]?.split(".")[0];
  if (domain && !FREE.has(domain.toLowerCase())) ideas.push(domain[0]!.toUpperCase() + domain.slice(1));
  const first = name.trim().split(/\s+/)[0];
  if (first) ideas.push(`${first}'s Workspace`);
  return ideas.slice(0, 2);
}

export function RegisterForm() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [dir, setDir] = useState(1);
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "", workspaceName: "" });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [generated, setGenerated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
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
              <AnimatePresence>
                {emailFix(v.email) && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden pt-1 text-xs text-ink-soft"
                  >
                    Did you mean{" "}
                    <button
                      type="button"
                      onClick={() => setV((x) => ({ ...x, email: emailFix(x.email) ?? x.email }))}
                      className="font-medium text-brand-600 hover:underline"
                    >
                      {emailFix(v.email)}
                    </button>
                    ?
                  </motion.p>
                )}
              </AnimatePresence>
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
              <button
                type="button"
                onClick={() => {
                  const pw = generatePassword();
                  setV((x) => ({ ...x, password: pw, confirm: pw }));
                  setGenerated(pw);
                  setCopied(false);
                }}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-ai-700 hover:underline"
              >
                <Wand2 size={12} aria-hidden="true" /> Suggest a strong password
              </button>
              <AnimatePresence>
                {generated && v.password === generated && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-ai-500/30 bg-ai-50/60 px-3 py-2"
                  >
                    <code className="select-all break-all text-sm text-ink">{generated}</code>
                    <button
                      type="button"
                      aria-label="Copy password"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(generated);
                          setCopied(true);
                        } catch {
                          /* clipboard blocked: the password stays selectable */
                        }
                      }}
                      className="shrink-0 rounded p-1 text-ai-700 hover:bg-ai-50"
                    >
                      {copied ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
              {generated && v.password === generated && (
                <p className="pt-1 text-xs text-ink-soft">Save it in your password manager. It is filled into both fields.</p>
              )}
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
            {!v.workspaceName && workspaceIdeas(v.name, v.email).length > 0 && (
              <div className="-mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                Ideas:
                {workspaceIdeas(v.name, v.email).map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setV((x) => ({ ...x, workspaceName: idea }))}
                    className="rounded-full border border-surface-line bg-surface-card px-2.5 py-1 font-medium text-ink transition hover:border-brand-500/50 hover:bg-brand-50"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            )}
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
