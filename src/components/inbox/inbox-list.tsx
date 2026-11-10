"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Badge, SentimentBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { FeedbackActions } from "@/components/inbox/feedback-actions";
import { apiFetch } from "@/lib/client-api";
import { CHANNEL_LABEL, STATUSES, STATUS_LABEL } from "@/lib/labels";
import { ReclassifyButton } from "@/components/ai/reclassify-button";
import type { Channel, ClassificationStatus, FeedbackStatus, Sentiment } from "@prisma/client";

export interface InboxItem {
  id: string;
  content: string;
  channel: Channel;
  customerLabel: string | null;
  status: FeedbackStatus;
  sentiment: Sentiment | null;
  classificationStatus: ClassificationStatus;
  classificationError: string | null;
  featureArea: string | null;
  submittedAt: string;
  themes: { theme: { id: string; name: string } }[];
}

export function InboxList({ items, canWrite }: { items: InboxItem[]; canWrite: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<FeedbackStatus>("REVIEWED");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function bulk(body: object, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch<{ affected: number }>("/api/feedback/bulk", { method: "POST", body });
      setMsg({ tone: "success", text: `${r.affected} ${r.affected === 1 ? "item" : "items"} ${done}.` });
      setSelected(new Set());
      router.refresh();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Bulk action failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {canWrite && (
        <div className="flex flex-wrap items-center gap-3 border-b border-surface-line px-5 py-3 text-sm">
          <label className="flex items-center gap-2 text-ink-soft">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
              className="h-4 w-4 rounded border-surface-line"
            />
            Select all on this page
          </label>
          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bulk actions">
              <span className="font-medium text-ink">{selected.size} selected</span>
              <select
                aria-label="New status"
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as FeedbackStatus)}
                className="h-8 rounded-lg border border-surface-line bg-white px-2"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => bulk({ action: "status", ids: [...selected], status: bulkStatus }, "updated")}
              >
                Set status
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() => {
                  if (confirm(`Delete ${selected.size} selected items? This cannot be undone.`))
                    bulk({ action: "delete", ids: [...selected] }, "deleted");
                }}
              >
                Delete
              </Button>
            </div>
          )}
        </div>
      )}
      {msg && (
        <div className="px-5 pt-3">
          <FormAlert message={msg.text} tone={msg.tone} />
        </div>
      )}
      <ul className="divide-y divide-surface-line">
        {items.map((f) => (
          <li key={f.id} className="flex gap-3 px-5 py-4">
            {canWrite && (
              <input
                type="checkbox"
                aria-label="Select feedback"
                checked={selected.has(f.id)}
                onChange={() => toggle(f.id)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-surface-line"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 max-w-2xl">
                <Link href={`/inbox/${f.id}`} className="text-sm text-ink hover:underline">
                  {f.content}
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-faint">
                  <Badge>{CHANNEL_LABEL[f.channel]}</Badge>
                  <SentimentBadge sentiment={f.sentiment} />
                  {f.classificationStatus === "FAILED" && (
                    <Badge className="bg-negative-50 text-negative-700" title={f.classificationError ?? undefined}>
                      Classification failed, will retry
                    </Badge>
                  )}
                  {f.classificationStatus === "NEEDS_REVIEW" && (
                    <Badge className="bg-neutral-50 text-neutral-700" title={f.classificationError ?? undefined}>
                      Needs review
                    </Badge>
                  )}
                  {f.featureArea && <Badge>{f.featureArea}</Badge>}
                  {f.themes.map((t) => (
                    <Badge key={t.theme.id} className="bg-brand-50 text-brand-700">
                      {t.theme.name}
                    </Badge>
                  ))}
                  <span>
                    {format(new Date(f.submittedAt), "d MMM yyyy")}
                    {f.customerLabel ? ` · ${f.customerLabel}` : ""}
                  </span>
                </div>
              </div>
              {canWrite ? (
                <div className="flex flex-col items-end gap-2">
                  <FeedbackActions id={f.id} status={f.status} />
                  {(f.classificationStatus === "FAILED" || f.classificationStatus === "NEEDS_REVIEW") && (
                    <ReclassifyButton id={f.id} label="Retry" />
                  )}
                </div>
              ) : (
                <StatusBadge status={f.status} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
