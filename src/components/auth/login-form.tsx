"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { useHydrated } from "@/lib/use-hydrated";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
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
  }

  return (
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
  );
}
