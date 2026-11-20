"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { format, subDays, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { FileText, Save, Sparkles, Trash2 } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, FormAlert, inputClass, selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { PrintButton } from "@/components/reports/print-button";
import { ReportDocument } from "@/components/reports/report-document";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import type { ReportContent } from "@/services/report.service";

export interface ReportRow {
  id: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
  createdBy: string | null;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const PERIODS = [
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "last-month", label: "Last month" },
  { id: "this-month", label: "This month so far" },
  { id: "custom", label: "Custom range" },
] as const;

function rangeFor(id: string): { from: string; to: string } | null {
  const now = new Date();
  switch (id) {
    case "7d":
      return { from: iso(subDays(now, 6)), to: iso(now) };
    case "30d":
      return { from: iso(subDays(now, 29)), to: iso(now) };
    case "90d":
      return { from: iso(subDays(now, 89)), to: iso(now) };
    case "last-month": {
      const m = subMonths(now, 1);
      return { from: iso(startOfMonth(m)), to: iso(endOfMonth(m)) };
    }
    case "this-month":
      return { from: iso(startOfMonth(now)), to: iso(now) };
    default:
      return null;
  }
}

export function ReportsWorkspace({ reports, canCreate }: { reports: ReportRow[]; canCreate: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [period, setPeriod] = useState<string>("30d");
  const [from, setFrom] = useState(rangeFor("30d")!.from);
  const [to, setTo] = useState(rangeFor("30d")!.to);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState<null | "gen" | "save">(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [draft, setDraft] = useState<{ title: string; content: ReportContent; saved?: boolean } | null>(null);
  const [del, setDel] = useState<ReportRow | null>(null);

  const choose = (id: string) => {
    setPeriod(id);
    const r = rangeFor(id);
    if (r) {
      setFrom(r.from);
      setTo(r.to);
    }
  };
  const body = () => ({ from, to, title });
  const fail = (e: unknown) => {
    if (e instanceof ClientApiError) {
      setFieldErrors(e.fieldErrors ?? {});
      setError(e.fieldErrors ? null : e.message);
    } else setError("Could not reach the server. Try again.");
  };

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy("gen");
    setError(null);
    setFieldErrors({});
    try {
      setDraft(await apiFetch("/api/reports/preview", { method: "POST", body: body() }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }
  async function save() {
    setBusy("save");
    try {
      const r = await apiFetch<{ id: string }>("/api/reports", { method: "POST", body: { ...body(), title: draft?.title } });
      toast({ tone: "success", title: "Report saved" });
      setDraft((d) => (d ? { ...d, saved: true } : d));
      router.refresh();
      return r;
    } catch (err) {
      toast({ tone: "error", title: "Could not save report", description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(null);
    }
  }
  async function remove(r: ReportRow) {
    try {
      await apiFetch(`/api/reports/${r.id}`, { method: "DELETE" });
      toast({ tone: "success", title: "Report deleted" });
      router.refresh();
    } catch (err) {
      toast({ tone: "error", title: "Could not delete", description: err instanceof Error ? err.message : undefined });
    } finally {
      setDel(null);
    }
  }
  const fe = (k: string) => fieldErrors[k]?.[0];
  const latest = reports[0];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total reports", String(reports.length), "Saved in this workspace"],
          ["Latest report", latest ? latest.title : "—", latest ? "Most recently saved" : "None yet"],
          [
            "Reporting period",
            latest ? `${format(new Date(latest.periodStart), "d MMM")} – ${format(new Date(latest.periodEnd), "d MMM yyyy")}` : "—",
            "Of the latest report",
          ],
          [
            "Created",
            latest ? format(new Date(latest.createdAt), "d MMM yyyy") : "—",
            latest?.createdBy ? `By ${latest.createdBy}` : "Date of the latest report",
          ],
        ].map(([l, v, h]) => (
          <div key={l} className="rounded-xl border border-surface-line bg-surface-card p-5 shadow-card">
            <p className="text-sm text-ink-soft">{l}</p>
            <p className="mt-2 line-clamp-2 text-lg font-semibold tracking-tight text-ink">{v}</p>
            <p className="mt-1 text-xs text-ink-faint">{h}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-6 print:hidden">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-ink">Generate a report</h2>
            <p className="mt-0.5 text-[13px] text-ink-soft">Built from your real feedback for the dates you choose.</p>
            {canCreate ? (
              <form onSubmit={generate} className="mt-4 space-y-4" noValidate>
                <FormAlert message={error} />
                <Field label="Reporting period" htmlFor="period">
                  <select id="period" value={period} onChange={(e) => choose(e.target.value)} className={selectClass}>
                    {PERIODS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Start date" htmlFor="r-from" error={fe("from")}>
                    <input
                      id="r-from"
                      type="date"
                      value={from}
                      max={to}
                      onChange={(e) => {
                        setFrom(e.target.value);
                        setPeriod("custom");
                      }}
                      className={inputClass}
                      required
                    />
                  </Field>
                  <Field label="End date" htmlFor="r-to" error={fe("to")}>
                    <input
                      id="r-to"
                      type="date"
                      value={to}
                      min={from}
                      onChange={(e) => {
                        setTo(e.target.value);
                        setPeriod("custom");
                      }}
                      className={inputClass}
                      required
                    />
                  </Field>
                </div>
                <Field label="Title (optional)" htmlFor="r-title" error={fe("title")}>
                  <input
                    id="r-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={120}
                    placeholder="Voice of Customer, Q4"
                    className={inputClass}
                  />
                </Field>
                <Button type="submit" className="w-full" loading={busy === "gen"}>
                  <Sparkles size={15} aria-hidden="true" />
                  {busy === "gen" ? "Generating…" : "Generate report"}
                </Button>
              </form>
            ) : (
              <p className="mt-4 text-sm text-ink-soft">Viewers can read saved reports. Ask an analyst or admin to create one.</p>
            )}
          </Card>

          <Card>
            <div className="border-b border-surface-line px-5 py-4">
              <h2 className="text-[15px] font-semibold text-ink">Report history</h2>
            </div>
            {reports.length === 0 ? (
              <EmptyState
                icon={<FileText size={18} />}
                title="No saved reports"
                description="Generate a report and save it to keep it here."
              />
            ) : (
              <ul className="divide-y divide-surface-line">
                {reports.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2 px-5 py-3">
                    <div className="min-w-0">
                      <Link href={`/reports/${r.id}`} className="line-clamp-2 text-sm font-medium text-ink hover:underline">
                        {r.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-ink-faint">
                        {format(new Date(r.periodStart), "d MMM")} – {format(new Date(r.periodEnd), "d MMM yyyy")} · saved{" "}
                        {format(new Date(r.createdAt), "d MMM")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Link href={`/reports/${r.id}`} className="rounded-lg px-2 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50">
                        View
                      </Link>
                      {canCreate && (
                        <button
                          onClick={() => setDel(r)}
                          aria-label={`Delete ${r.title}`}
                          className="rounded-lg p-1.5 text-ink-faint hover:bg-negative-50 hover:text-negative-700"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0">
          {draft ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <p className="text-sm text-ink-soft">
                  {draft.saved ? "Saved to report history." : "Draft. Save it to keep it in report history."}
                </p>
                <div className="flex gap-2">
                  <PrintButton />
                  <Button onClick={save} loading={busy === "save"} disabled={draft.saved}>
                    <Save size={15} aria-hidden="true" />
                    {draft.saved ? "Saved" : "Save report"}
                  </Button>
                </div>
              </div>
              <ReportDocument title={draft.title} content={draft.content} />
            </div>
          ) : (
            <Card>
              <EmptyState
                icon={<FileText size={20} />}
                title="Your report appears here"
                description="Choose a period and generate a report. It is laid out as a document you can save and export as a PDF."
              />
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={() => del && remove(del)}
        title="Delete this report?"
        description={del?.title ?? ""}
        confirmLabel="Delete"
      />
    </div>
  );
}
