"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, PasswordInput } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { changePasswordSchema } from "@/lib/validations/password";

export function ChangePasswordForm() {
  const { toast } = useToast();
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = { currentPassword: String(f.get("currentPassword")), newPassword: String(f.get("newPassword")) };
    setError(null);
    const parsed = changePasswordSchema.safeParse(body);
    const local: Record<string, string[]> = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
    if (body.newPassword !== String(f.get("confirm"))) local.confirm = ["Passwords do not match."];
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      await apiFetch("/api/account/password", { method: "POST", body });
      toast({ tone: "success", title: "Password changed", description: "Use the new password next time you log in." });
      form.reset();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
      } else setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const fe = (k: string) => errors[k]?.[0];

  return (
    <form onSubmit={onSubmit} className="max-w-md space-y-4" noValidate>
      <FormAlert message={error} />
      <Field label="Current password" htmlFor="currentPassword" error={fe("currentPassword")}>
        <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" invalid={!!fe("currentPassword")} />
      </Field>
      <Field
        label="New password"
        htmlFor="newPassword"
        error={fe("newPassword")}
        hint="At least 10 characters, with a letter and a number."
      >
        <PasswordInput id="newPassword" name="newPassword" autoComplete="new-password" invalid={!!fe("newPassword")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={fe("confirm")}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" invalid={!!fe("confirm")} />
      </Field>
      <Button type="submit" loading={busy}>
        {busy ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
