"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { apiFetch, ClientApiError } from "@/lib/client-api";

export function GenerateReportForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const today = new Date().toISOString().slice(0, 10);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const f = new FormData(e.currentTarget);
    const title = String(f.get("title") ?? "").trim();
    const body = custom
      ? { from: String(f.get("from")), to: String(f.get("to")), ...(title && { title }) }
      : { range: String(f.get("range")), ...(title && { title }) };
    try {
      const r = await apiFetch<{ id: string }>("/api/reports", { method: "POST", body });
      router.push(`/reports/${r.id}`);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setError(err.fieldErrors ? null : err.message);
      } else setError("Could not reach the server. Try again.");
      setBusy(false);
    }
  }

  if (!open)
    return (
      <Button onClick={() => setOpen(true)}>
        <FilePlus2 size={16} aria-hidden="true" />
        Generate report
      </Button>
    );
  const fe = (k: string) => fieldErrors[k]?.[0];
  return (
    <form onSubmit={onSubmit} className="w-full max-w-2xl space-y-4 rounded-xl border border-surface-line bg-white p-5" noValidate>
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-ink">New Voice-of-Customer report</h2>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={busy}>
          Close
        </Button>
      </div>
      <p className="text-sm text-ink-soft">
        Figures and quotations are calculated from your feedback. The written summary is checked against those figures before it is saved.
      </p>
      <FormAlert message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Period" htmlFor="rp-range" error={fe("range")}>
          <select id="rp-range" name="range" defaultValue="30d" className={inputClass} disabled={custom}>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        </Field>
        <Field label="Title (optional)" htmlFor="rp-title" error={fe("title")}>
          <input id="rp-title" name="title" maxLength={120} placeholder="Voice of Customer: …" className={inputClass} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-soft">
        <input
          type="checkbox"
          checked={custom}
          onChange={(e) => setCustom(e.target.checked)}
          className="h-4 w-4 rounded border-surface-line"
        />
        Use a custom date range
      </label>
      {custom && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From" htmlFor="rp-from" error={fe("from")}>
            <input id="rp-from" name="from" type="date" max={today} required className={inputClass} />
          </Field>
          <Field label="To (inclusive)" htmlFor="rp-to" error={fe("to")}>
            <input id="rp-to" name="to" type="date" max={today} required className={inputClass} />
          </Field>
        </div>
      )}
      {busy && (
        <p role="status" className="animate-pulse text-sm text-ink-soft">
          Calculating statistics and writing the summary. This can take up to a minute…
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Generating…" : "Generate"}
      </Button>
    </form>
  );
}
