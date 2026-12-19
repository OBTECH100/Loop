"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FormAlert, PasswordInput, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { OtpInput } from "@/components/auth/otp-input";
import { TimeAgo } from "@/components/security/time-ago";
import { apiFetch, ClientApiError } from "@/lib/client-api";

type Step = "idle" | "scan" | "codes" | "disable" | "regenerate";

/** Turn two-factor authentication on or off, and manage recovery codes. */
export function TwoFactorCard({ enabled, enabledAt, recoveryCodesLeft }: { enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("idle");
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const fail = (err: unknown) => {
    if (err instanceof ClientApiError) {
      setFieldErrors(err.fieldErrors ?? {});
      setError(err.fieldErrors ? null : err.message);
    } else setError("Could not reach the server. Try again.");
  };
  const reset = () => {
    setStep("idle");
    setCode("");
    setPassword("");
    setError(null);
    setFieldErrors({});
    setSetup(null);
    setSaved(false);
  };

  async function start() {
    setBusy(true);
    setError(null);
    try {
      setSetup(await apiFetch<{ secret: string; qrDataUrl: string }>("/api/security/2fa/setup", { method: "POST" }));
      setStep("scan");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(value: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>("/api/security/2fa/enable", { method: "POST", body: { code: value } });
      setRecovery(res.recoveryCodes);
      setStep("codes");
      setCode("");
    } catch (err) {
      setCode("");
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function reauth(kind: "disable" | "regenerate") {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      if (kind === "disable") {
        await apiFetch("/api/security/2fa/disable", { method: "POST", body: { password, code } });
        toast({ tone: "success", title: "Two-factor authentication turned off" });
        reset();
        router.refresh();
      } else {
        const res = await apiFetch<{ recoveryCodes: string[] }>("/api/security/2fa/recovery-codes", { method: "POST", body: { password, code } });
        setRecovery(res.recoveryCodes);
        setStep("codes");
        setPassword("");
        setCode("");
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(recovery.join("\n"));
      toast({ tone: "success", title: "Recovery codes copied" });
    } catch {
      toast({ tone: "error", title: "Could not copy. Select the codes and copy them by hand." });
    }
  }
  function downloadCodes() {
    const blob = new Blob([`LOOP recovery codes\nEach code works once.\n\n${recovery.join("\n")}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "loop-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const fe = (k: string) => fieldErrors[k]?.[0];

  return (
    <Card className="p-6" id="two-factor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            Two-factor authentication
            {enabled ? <Badge className="bg-positive-50 text-positive-700">On</Badge> : <Badge className="bg-neutral-50 text-neutral-700">Off</Badge>}
          </h2>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">
            Adds a second step when you sign in: a 6-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).
            Even if someone learns your password, they can’t get in without your phone.
          </p>
          {enabled && enabledAt && (
            <p className="mt-1 text-xs text-ink-soft">
              Turned on <TimeAgo iso={enabledAt} /> · {recoveryCodesLeft} recovery {recoveryCodesLeft === 1 ? "code" : "codes"} left
            </p>
          )}
        </div>
        {step === "idle" && !enabled && (
          <Button onClick={start} loading={busy}>
            <ShieldCheck size={16} aria-hidden="true" /> Set up
          </Button>
        )}
        {step === "idle" && enabled && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setStep("regenerate")}>
              New recovery codes
            </Button>
            <Button variant="danger" size="sm" onClick={() => setStep("disable")}>
              Turn off
            </Button>
          </div>
        )}
      </div>

      {step === "idle" && <FormAlert message={error} />}

      {step === "scan" && setup && (
        <div className="mt-5 grid grid-cols-1 gap-6 border-t border-surface-line pt-5 sm:grid-cols-[auto_1fr]">
          <div>
            {/* A QR code must be dark on a LIGHT background to scan, in dark mode too, so this one background is deliberately fixed.
                (A plain <img> is right here: it is an inline data URL, so there is nothing for next/image to optimise.) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qrDataUrl}
              alt="QR code to scan with your authenticator app"
              width={224}
              height={224}
              style={{ backgroundColor: "#ffffff" }}
              className="rounded-lg border border-surface-line p-2"
            />
          </div>
          <div className="space-y-4">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
              <li>Open your authenticator app and choose “Add account” (scan a QR code).</li>
              <li>Scan the picture. Can’t scan? Enter this key by hand:</li>
            </ol>
            <code className="block select-all break-all rounded-lg bg-surface-sunken px-3 py-2 font-mono text-sm tracking-wider text-ink">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
            <div>
              <p className="mb-2 text-sm font-medium text-ink">3. Enter the 6-digit code the app shows</p>
              <FormAlert message={error ?? fe("code") ?? null} />
              <div className="mt-2">
                <OtpInput
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) void confirm(v);
                  }}
                  disabled={busy}
                  invalid={!!(error || fe("code"))}
                  autoFocus
                />
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {step === "codes" && (
        <div className="mt-5 border-t border-surface-line pt-5">
          <p className="text-sm font-medium text-ink">Save your recovery codes</p>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">
            If you lose your phone, each of these codes lets you sign in once. They are shown <strong>only now</strong>. Keep them somewhere safe, such as a password manager or a printout.
          </p>
          <ul className="mt-3 grid max-w-md grid-cols-2 gap-2 rounded-lg bg-surface-sunken p-4 font-mono text-sm text-ink" aria-label="Recovery codes">
            {recovery.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={copyCodes}>
              Copy
            </Button>
            <Button variant="secondary" size="sm" onClick={downloadCodes}>
              <Download size={14} aria-hidden="true" /> Download
            </Button>
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="h-4 w-4 rounded border-surface-line accent-brand-600" />
            I’ve saved these codes somewhere safe
          </label>
          <Button
            className="mt-3"
            disabled={!saved}
            onClick={() => {
              reset();
              router.refresh();
            }}
          >
            Done
          </Button>
        </div>
      )}

      {(step === "disable" || step === "regenerate") && (
        <form
          className="mt-5 max-w-md space-y-4 border-t border-surface-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            void reauth(step);
          }}
        >
          <p className="text-sm text-ink-soft">{step === "disable" ? "To turn it off, confirm it’s you." : "Creating new codes cancels the old ones. Confirm it’s you."}</p>
          <FormAlert message={error} />
          <Field label="Your password" htmlFor="tf-password" error={fe("password")}>
            <PasswordInput id="tf-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" invalid={!!fe("password")} />
          </Field>
          <Field label="Authenticator code or a recovery code" htmlFor="tf-code" error={fe("code")}>
            <input id="tf-code" className={inputClass} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="text" aria-invalid={!!fe("code") || undefined} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" variant={step === "disable" ? "danger" : "primary"} loading={busy} disabled={!password || !code}>
              {step === "disable" ? "Turn off two-factor" : "Create new codes"}
            </Button>
            <Button type="button" variant="ghost" onClick={reset}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
