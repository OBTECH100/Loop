"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { useHydrated } from "@/lib/use-hydrated";
import { apiFetch, ClientApiError } from "@/lib/client-api";

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name")),
      email: String(f.get("email")),
      password: String(f.get("password")),
      workspaceName: String(f.get("workspaceName")),
    };
    try {
      await apiFetch("/api/auth/register", { method: "POST", body });
      const res = await signIn("credentials", { email: body.email, password: body.password, redirect: false });
      if (!res || res.error) throw new ClientApiError("Your workspace was created, but automatic login failed. Please log in.", 500);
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
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-lg font-semibold text-ink">Create your workspace</h1>
        <p className="mt-1 text-sm text-ink-soft">You will be the admin and can invite your team afterwards.</p>
      </div>
      <FormAlert message={error} />
      <Field label="Your name" htmlFor="name" error={fe("name")}>
        <input id="name" name="name" autoComplete="name" required className={inputClass} />
      </Field>
      <Field label="Work email" htmlFor="email" error={fe("email")}>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Workspace name" htmlFor="workspaceName" error={fe("workspaceName")} hint="Usually your company or team name.">
        <input id="workspaceName" name="workspaceName" required className={inputClass} />
      </Field>
      <Field label="Password" htmlFor="password" error={fe("password")} hint="At least 10 characters, with a letter and a number.">
        <input id="password" name="password" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      <Button type="submit" className="w-full" disabled={busy || !hydrated}>
        {busy ? "Creating workspace…" : "Create workspace"}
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
