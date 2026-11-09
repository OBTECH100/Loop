"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";

export function AddFeedbackForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const today = new Date().toISOString().slice(0, 10);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    setBusy(true);
    setError(null);
    setSaved(null);
    setFieldErrors({});
    const f = new FormData(formEl);
    try {
      await apiFetch("/api/feedback", {
        method: "POST",
        body: {
          content: String(f.get("content")),
          channel: String(f.get("channel")),
          customerLabel: String(f.get("customerLabel") ?? ""),
          submittedAt: String(f.get("submittedAt")),
        },
      });
      formEl.reset();
      setSaved("Feedback added.");
      router.refresh();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
      } else setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" />
        Add feedback
      </Button>
    );
  const fe = (k: string) => fieldErrors[k]?.[0];
  return (
    <form onSubmit={onSubmit} className="w-full space-y-4 rounded-xl border border-surface-line bg-white p-5" noValidate>
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-ink">Add feedback</h2>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      <FormAlert message={error} />
      <FormAlert message={saved} tone="success" />
      <Field label="What did the customer say?" htmlFor="content" error={fe("content")}>
        <textarea id="content" name="content" rows={4} required className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Channel" htmlFor="channel" error={fe("channel")}>
          <select id="channel" name="channel" className={inputClass} defaultValue="SUPPORT_TICKET">
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Customer (optional)" htmlFor="customerLabel" error={fe("customerLabel")}>
          <input id="customerLabel" name="customerLabel" className={inputClass} placeholder="Company or person" />
        </Field>
        <Field label="Date received" htmlFor="submittedAt" error={fe("submittedAt")}>
          <input id="submittedAt" name="submittedAt" type="date" max={today} defaultValue={today} className={inputClass} />
        </Field>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save feedback"}
      </Button>
    </form>
  );
}
