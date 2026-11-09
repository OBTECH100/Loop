"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FlaskConical, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/components/ui/field";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";

interface Summary {
  totalRows: number;
  imported: number;
  duplicates: number;
  invalid: number;
  errors: { row: number; message: string }[];
}

export function ImportPanel() {
  const router = useRouter();
  const [open, setOpen] = useState<null | "csv" | "sim">(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [simMsg, setSimMsg] = useState<string | null>(null);

  const reset = () => {
    setError(null);
    setSummary(null);
    setSimMsg(null);
  };

  async function uploadCsv(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    reset();
    const file = new FormData(e.currentTarget).get("file");
    if (!(file instanceof File) || file.size === 0) return setError("Choose a CSV file first.");
    if (file.size > 2 * 1024 * 1024) return setError("That file is larger than 2 MB. Split it into smaller files.");
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/feedback/import", { method: "POST", body });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new ClientApiError(json?.error?.message ?? "Import failed.", res.status);
      setSummary(json.data as Summary);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  async function simulate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    reset();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const channel = String(f.get("channel"));
      const r = await apiFetch<{ created: number; skipped: number }>("/api/feedback/simulate", {
        method: "POST",
        body: { count: Number(f.get("count")), ...(channel ? { channel } : {}) },
      });
      setSimMsg(
        `Added ${r.created} simulated ${r.created === 1 ? "item" : "items"}${r.skipped ? ` (${r.skipped} skipped as duplicates)` : ""}.`,
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate sample feedback.");
    } finally {
      setBusy(false);
    }
  }

  const stats: [string, number, string][] = summary
    ? [
        ["Rows read", summary.totalRows, ""],
        ["Imported", summary.imported, "text-positive-700"],
        ["Already existed / repeated", summary.duplicates, "text-neutral-700"],
        ["Invalid", summary.invalid, "text-negative-700"],
      ]
    : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            reset();
            setOpen(open === "csv" ? null : "csv");
          }}
          aria-expanded={open === "csv"}
        >
          <Upload size={16} aria-hidden="true" />
          Import CSV
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            reset();
            setOpen(open === "sim" ? null : "sim");
          }}
          aria-expanded={open === "sim"}
        >
          <FlaskConical size={16} aria-hidden="true" />
          Simulate channels
        </Button>
      </div>

      {open === "csv" && (
        <form onSubmit={uploadCsv} className="space-y-4 rounded-xl border border-surface-line bg-white p-5">
          <div>
            <h2 className="font-medium text-ink">Import feedback from CSV</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Columns: <code className="rounded bg-surface px-1">content</code>, <code className="rounded bg-surface px-1">channel</code>,{" "}
              <code className="rounded bg-surface px-1">customer_label</code>, <code className="rounded bg-surface px-1">created_at</code>.
              Up to 5,000 rows and 2 MB.{" "}
              <a
                href="/loop-feedback-template.csv"
                download
                className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
              >
                <Download size={13} aria-hidden="true" />
                Download template
              </a>
            </p>
          </div>
          <FormAlert message={error} />
          <Field label="CSV file" htmlFor="csv-file">
            <input id="csv-file" name="file" type="file" accept=".csv,text/csv" className={inputClass} />
          </Field>
          {busy && (
            <div role="status" className="space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-brand-600" />
              </div>
              <p className="text-xs text-ink-soft">Uploading and validating every row…</p>
            </div>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? "Importing…" : "Import"}
          </Button>

          {summary && (
            <div className="space-y-3 border-t border-surface-line pt-4" role="status">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                {stats.map(([label, value, tone]) => (
                  <div key={label} className="rounded-lg bg-surface p-3">
                    <p className="text-xs text-ink-soft">{label}</p>
                    <p className={`text-xl font-semibold ${tone}`}>{value}</p>
                  </div>
                ))}
              </div>
              {summary.errors.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-lg border border-surface-line">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-surface text-ink-soft">
                      <tr>
                        <th className="px-3 py-2 font-medium">Row</th>
                        <th className="px-3 py-2 font-medium">Problem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-line">
                      {summary.errors.map((er) => (
                        <tr key={`${er.row}-${er.message}`}>
                          <td className="px-3 py-2 tabular-nums">{er.row}</td>
                          <td className="px-3 py-2 text-ink-soft">{er.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {summary.invalid + summary.duplicates > summary.errors.length && (
                <p className="text-xs text-ink-faint">Showing the first {summary.errors.length} problems.</p>
              )}
              <p className="text-xs text-ink-faint">Row numbers match your spreadsheet (the header is row 1).</p>
            </div>
          )}
        </form>
      )}

      {open === "sim" && (
        <form onSubmit={simulate} className="space-y-4 rounded-xl border border-surface-line bg-white p-5">
          <div>
            <h2 className="font-medium text-ink">Simulate channel feedback</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Generates realistic <strong>sample</strong> feedback so you can explore LOOP. This is a simulation: LOOP is not connected to
              live support, app-store, survey, CRM or community platforms. Simulated items are labelled “(simulated)”.
            </p>
          </div>
          <FormAlert message={error} />
          <FormAlert message={simMsg} tone="success" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How many" htmlFor="sim-count">
              <select id="sim-count" name="count" defaultValue="10" className={inputClass}>
                {[5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Channel" htmlFor="sim-channel">
              <select id="sim-channel" name="channel" defaultValue="" className={inputClass}>
                <option value="">All five channels</option>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_LABEL[c]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? "Generating…" : "Generate sample feedback"}
          </Button>
        </form>
      )}
    </div>
  );
}
