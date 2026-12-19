"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FlaskConical, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormAlert, inputClass, selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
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

  // Opened from the command palette (Ctrl/⌘ K), either by hash on arrival or by event when already here.
  useEffect(() => {
    const open = () => {
      setOpen("csv");
      history.replaceState(null, "", window.location.pathname + window.location.search);
    };
    if (window.location.hash === "#import") open();
    const on = (e: Event) => (e as CustomEvent).detail === "import" && open();
    window.addEventListener("loop:open", on);
    return () => window.removeEventListener("loop:open", on);
  }, []);
  const { toast } = useToast();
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
      toast({ tone: "success", title: "Import finished", description: `${(json.data as Summary).imported} imported.` });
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
      toast({ tone: "success", title: "Sample feedback added" });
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

  const close = () => {
    setOpen(null);
    reset();
  };

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          reset();
          setOpen("csv");
        }}
      >
        <Upload size={16} aria-hidden="true" />
        Import CSV
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          reset();
          setOpen("sim");
        }}
      >
        <FlaskConical size={16} aria-hidden="true" />
        Simulate channels
      </Button>

      <Dialog
        open={open === "csv"}
        onClose={close}
        title="Import feedback from CSV"
        description="Up to 5,000 rows and 2 MB per file."
        className="sm:max-w-xl"
      >
        <form onSubmit={uploadCsv} className="space-y-4">
          <p className="text-sm text-ink-soft">
            Columns: <code className="rounded bg-surface-sunken px-1">content</code>,{" "}
            <code className="rounded bg-surface-sunken px-1">channel</code>,{" "}
            <code className="rounded bg-surface-sunken px-1">customer_label</code>,{" "}
            <code className="rounded bg-surface-sunken px-1">created_at</code>.{" "}
            <a
              href="/loop-feedback-template.csv"
              download
              className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
            >
              <Download size={13} aria-hidden="true" />
              Download template
            </a>
          </p>
          <FormAlert message={error} />
          <Field label="CSV file" htmlFor="csv-file">
            <input id="csv-file" name="file" type="file" accept=".csv,text/csv" className={inputClass} />
          </Field>
          {busy && (
            <div role="status" className="space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-brand-600" />
              </div>
              <p className="text-xs text-ink-soft">Uploading and validating every row…</p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              {summary ? "Done" : "Cancel"}
            </Button>
            <Button type="submit" loading={busy}>
              {busy ? "Importing…" : "Import"}
            </Button>
          </div>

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
                <div className="max-h-56 overflow-auto rounded-lg border border-surface-line">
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
      </Dialog>

      <Dialog open={open === "sim"} onClose={close} title="Simulate channel feedback" className="sm:max-w-lg">
        <form onSubmit={simulate} className="space-y-4">
          <p className="text-sm text-ink-soft">
            Generates realistic <strong>sample</strong> feedback so you can explore LOOP. This is a simulation: LOOP is not connected to
            live support, app-store, survey, CRM or community platforms. Simulated items are labelled “(simulated)”.
          </p>
          <FormAlert message={error} />
          <FormAlert message={simMsg} tone="success" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="How many" htmlFor="sim-count">
              <select id="sim-count" name="count" defaultValue="10" className={selectClass}>
                {[5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Channel" htmlFor="sim-channel">
              <select id="sim-channel" name="channel" defaultValue="" className={selectClass}>
                <option value="">All five channels</option>
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_LABEL[c]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            <Button type="submit" loading={busy}>
              {busy ? "Generating…" : "Generate sample feedback"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
