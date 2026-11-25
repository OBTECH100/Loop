"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { FormAlert } from "@/components/ui/field";
import { AuthButton, AuthPasswordInput, AuthTextInput } from "@/components/auth/auth-fields";
import { Mail, User } from "lucide-react";
import { SocialRow } from "@/components/auth/auth-card";
import { FormStagger, PasswordStrength, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { registerSchema } from "@/lib/validations/auth";
import { devCodeKey } from "@/lib/dev-code";
import { deriveWorkspaceName } from "@/lib/workspace-name";

export { deriveWorkspaceName };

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

/** The form asks only for what a person expects; the workspace is created for them (see deriveWorkspaceName). */
export function RegisterForm({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const fe = (k: string) => errors[k]?.[0];
  const fix = emailFix(v.email);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const body = { name: v.name, email: v.email, password: v.password, workspaceName: deriveWorkspaceName(v.name, v.email) };
    // Validate in the browser with the same schema the server uses.
    const parsed = registerSchema.safeParse(body);
    const local: Record<string, string[]> = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
    if (v.password !== v.confirm) local.confirm = ["Passwords do not match."];
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const created = await apiFetch<{ verificationRequired?: boolean; emailSent?: boolean; devCode?: string }>("/api/auth/register", { method: "POST", body });
      if (created?.verificationRequired) {
        // The account exists but must be confirmed with the emailed 6-digit code before anyone can sign in.
        try {
          if (created.devCode) sessionStorage.setItem(devCodeKey(body.email), created.devCode); // local development only
        } catch {
          /* ignore */
        }
        const failed = !created.emailSent && !created.devCode;
        router.push(`/verify-email?email=${encodeURIComponent(body.email.trim().toLowerCase())}${failed ? "&sent=0" : ""}`);
        return;
      }
      const res = await signIn("credentials", { email: body.email, password: body.password, redirect: false });
      if (!res || res.error) throw new ClientApiError("Your account was created, but automatic login failed. Please log in.", 500);
      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1000);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors?.email || err.fieldErrors?.password || err.fieldErrors?.name ? null : err.message);
      } else setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  if (done) return <SuccessBurst title="Account created" subtitle="Setting up your workspace…" />;

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        <FormStagger className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Rise className="sm:col-span-2">
            <Shake trigger={error}>
              <FormAlert message={error} />
            </Shake>
          </Rise>
          <Rise>
            <AuthTextInput
              id="name"
              name="name"
              label="Full name"
              placeholder="Jane Doe"
              icon={User}
              autoComplete="name"
              required
              value={v.name}
              onChange={set("name")}
              error={fe("name")}
            />
          </Rise>
          <Rise>
            <AuthTextInput
              id="email"
              name="email"
              type="email"
              label="Work email"
              placeholder="you@company.com"
              icon={Mail}
              autoComplete="email"
              required
              value={v.email}
              onChange={set("email")}
              error={fe("email")}
            />
            {fix && !fe("email") && (
              <p className="pt-1.5 text-xs text-ink-soft">
                Did you mean{" "}
                <button
                  type="button"
                  onClick={() => setV((s) => ({ ...s, email: fix }))}
                  className="font-medium text-brand-600 hover:underline"
                >
                  {fix}
                </button>
                ?
              </p>
            )}
          </Rise>
          <Rise>
            <AuthPasswordInput
              id="password"
              name="password"
              label="Password"
              placeholder="Create a password"
              autoComplete="new-password"
              required
              value={v.password}
              onChange={set("password")}
              error={fe("password")}
            />
            {v.password && <PasswordStrength value={v.password} />}
          </Rise>
          <Rise>
            <AuthPasswordInput
              id="confirm"
              name="confirm"
              label="Confirm password"
              placeholder="Repeat password"
              autoComplete="new-password"
              required
              value={v.confirm}
              onChange={set("confirm")}
              error={fe("confirm")}
            />
          </Rise>
          <Rise className="sm:col-span-2">
            <p className="text-center text-xs leading-snug text-ink-faint">
              Your workspace is created for you and can be renamed any time in Settings.
            </p>
          </Rise>
          <Rise className="sm:col-span-2">
            <AuthButton loading={busy}>{busy ? "Creating account…" : "Create account"}</AuthButton>
          </Rise>
        </FormStagger>
      </form>
      <SocialRow googleEnabled={googleEnabled} />
    </>
  );
}
