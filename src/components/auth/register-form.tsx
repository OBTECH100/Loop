"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { registerSchema } from "@/lib/validations/auth";

export function RegisterForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name")),
      email: String(f.get("email")),
      password: String(f.get("password")),
      workspaceName: String(f.get("workspaceName")),
    };
    // Validate in the browser first with the same schema the server uses.
    const parsed = registerSchema.safeParse(body);
    const local: Record<string, string[]> = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
    if (body.password !== String(f.get("confirm"))) local.confirm = ["Passwords do not match."];
    if (Object.keys(local).length) return setFieldErrors(local);

    setBusy(true);
    try {
      await apiFetch("/api/auth/register", { method: "POST", body });
      const res = await signIn("credentials", { email: body.email, password: body.password, redirect: false });
      if (!res || res.error) throw new ClientApiError("Your workspace was created, but automatic login failed. Please log in.", 500);
      toast({ tone: "success", title: "Workspace created", description: "Welcome to LOOP." });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
      } else setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  const fe = (k: string) => fieldErrors[k]?.[0];
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Create your workspace</h1>
        <p className="mt-1.5 text-sm text-ink-soft">You will be the admin and can add your team afterwards.</p>
      </div>
      <FormAlert message={error} />
      <Field label="Full name" htmlFor="name" error={fe("name")}>
        <input id="name" name="name" autoComplete="name" required className={inputClass} />
      </Field>
      <Field label="Workspace name" htmlFor="workspaceName" error={fe("workspaceName")} hint="Usually your company or team name.">
        <input id="workspaceName" name="workspaceName" required className={inputClass} />
      </Field>
      <Field label="Work email" htmlFor="email" error={fe("email")}>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Password" htmlFor="password" error={fe("password")} hint="At least 10 characters, with a letter and a number.">
        <PasswordInput id="password" name="password" autoComplete="new-password" required invalid={!!fe("password")} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" error={fe("confirm")}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required invalid={!!fe("confirm")} />
      </Field>
      <Button type="submit" className="w-full" loading={busy}>
        {busy ? "Creating workspace…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
