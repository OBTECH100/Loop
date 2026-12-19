"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormAlert } from "@/components/ui/field";
import { AuthButton, AuthPasswordInput } from "@/components/auth/auth-fields";
import { FormStagger, PasswordStrength, Rise, Shake, SuccessBurst } from "@/components/auth/auth-bits";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { resetPasswordSchema } from "@/lib/validations/password";

/** Second half of "forgot password": the person arrived from the emailed link and chooses a new password. */
export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [v, setV] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const fe = (k: string) => errors[k]?.[0];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = resetPasswordSchema.safeParse({ token, password: v.password });
    const local: Record<string, string[]> = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
    if (v.password !== v.confirm) local.confirm = ["Passwords do not match."];
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      await apiFetch("/api/auth/reset-password", { method: "POST", body: { token, password: v.password } });
      setDone(true);
      setTimeout(() => router.push("/login?reset=1"), 1400);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors?.password ? null : err.message);
      } else setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  if (done) return <SuccessBurst title="Password updated" subtitle="Taking you to sign in…" />;

  return (
    <form onSubmit={onSubmit} noValidate>
      <FormStagger className="space-y-5">
        <Rise>
          <Shake trigger={error}>
            <FormAlert message={error} />
          </Shake>
        </Rise>
        <Rise>
          <AuthPasswordInput
            id="password"
            name="password"
            label="New password"
            placeholder="Create a new password"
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
            label="Confirm new password"
            placeholder="Repeat the new password"
            autoComplete="new-password"
            required
            value={v.confirm}
            onChange={set("confirm")}
            error={fe("confirm")}
          />
        </Rise>
        <Rise>
          <AuthButton loading={busy}>{busy ? "Updating…" : "Update password"}</AuthButton>
        </Rise>
      </FormStagger>
    </form>
  );
}
