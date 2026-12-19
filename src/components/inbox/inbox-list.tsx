"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, ChevronsUpDown, Eye, Trash2, X } from "lucide-react";
import { Badge, SentimentBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { FeedbackPanel } from "@/components/inbox/feedback-panel";
import { apiFetch } from "@/lib/client-api";
import { cn } from "@/lib/utils";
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

type SortKey = "submittedAt" | "customer" | "sentiment" | "status";
const SENT_ORDER: Record<string, number> = { NEGATIVE: 0, NEUTRAL: 1, POSITIVE: 2, none: 3 };

export function InboxList({ items, canWrite }: { items: InboxItem[]; canWrite: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<FeedbackStatus>("REVIEWED");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ ids: string[] } | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "submittedAt", dir: "desc" });

  const rows = useMemo(() => {
    const val = (f: InboxItem) =>
      sort.key === "submittedAt"
        ? f.submittedAt
        : sort.key === "customer"
          ? (f.customerLabel ?? "").toLowerCase()
          : sort.key === "status"
            ? f.status
            : (SENT_ORDER[f.sentiment ?? "none"] ?? 3);
    return [...items].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = x < y ? -1 : x > y ? 1 : 0;
      return sort.dir === "asc" ? c : -c;
    });
  }, [items, sort]);

  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const sortBy = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "submittedAt" ? "desc" : "asc" }));

  async function bulk(body: object, done: string) {
    setBusy(true);
    try {
      const r = await apiFetch<{ affected: number }>("/api/feedback/bulk", { method: "POST", body });
      toast({ tone: "success", title: `${r.affected} ${r.affected === 1 ? "item" : "items"} ${done}` });
      setSelected(new Set());
      setConfirm(null);
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Bulk action failed", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  }

  const SortHead = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => {
    const active = sort.key === k;
    const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        className={cn("px-3 py-2.5 font-medium", className)}
      >
        <button onClick={() => sortBy(k)} className="inline-flex items-center gap-1 hover:text-ink">
          {children}
          <Icon size={13} className={active ? "text-ink" : "text-ink-faint"} aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <div>
      {canWrite && (
        <div className="flex flex-wrap items-center gap-3 border-b border-surface-line px-4 py-2.5 text-sm">
          <label className="flex items-center gap-2 text-ink-soft">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
              className="h-4 w-4 rounded border-surface-line accent-brand-600"
            />
            Select all on this page
          </label>
          {sort.key !== "submittedAt" || sort.dir !== "desc" ? (
            <span className="ml-auto text-xs text-ink-faint">Sorted within this page</span>
          ) : null}
        </div>
      )}

      {/* Desktop table */}
      <div className="hidden relative overflow-x-auto xl:block">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="border-b border-surface-line bg-surface text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              {canWrite && <th className="w-10 px-3 py-2.5" scope="col" />}
              <SortHead k="customer" className="hidden 2xl:table-cell">
                Customer
              </SortHead>
              <th scope="col" className="min-w-[16rem] px-3 py-2.5 font-medium">
                Feedback
              </th>
              <th scope="col" className="hidden px-3 py-2.5 font-medium 2xl:table-cell">
                Channel
              </th>
              <SortHead k="sentiment">Sentiment</SortHead>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Theme
              </th>
              <SortHead k="status">Status</SortHead>
              <SortHead k="submittedAt">Date</SortHead>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-line">
            {rows.map((f, idx) => (
              <motion.tr
                key={f.id}
                layout="position"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx, 10) * 0.02 }}
                onClick={() => setOpenId(f.id)}
                className={cn("group cursor-pointer align-top transition-colors hover:bg-surface", selected.has(f.id) && "bg-brand-50/50")}
              >
                {canWrite && (
                  <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label="Select feedback"
                      checked={selected.has(f.id)}
                      onChange={() => toggle(f.id)}
                      className="h-4 w-4 rounded border-surface-line accent-brand-600"
                    />
                  </td>
                )}
                <td className="hidden max-w-[10rem] px-3 py-3.5 text-ink-soft 2xl:table-cell">
                  <span className="line-clamp-1">{f.customerLabel ?? "—"}</span>
                </td>
                <td className="min-w-[16rem] max-w-md px-3 py-3.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenId(f.id);
                    }}
                    className="line-clamp-2 text-left text-ink hover:underline"
                  >
                    {f.content}
                  </button>
                  <span className="mt-1 block truncate text-xs text-ink-faint 2xl:hidden">
                    {[f.customerLabel, CHANNEL_LABEL[f.channel]].filter(Boolean).join(" · ")}
                  </span>
                </td>
                <td className="hidden px-3 py-3.5 2xl:table-cell">
                  <Badge>{CHANNEL_LABEL[f.channel]}</Badge>
                </td>
                <td className="px-3 py-3.5">
                  <SentimentBadge sentiment={f.sentiment} />
                </td>
                <td className="px-3 py-3.5">
                  <div className="flex max-w-[11rem] flex-wrap gap-1">
                    {f.themes.length ? (
                      f.themes.map((t) => (
                        <Badge key={t.theme.id} className="bg-brand-50 text-brand-700">
                          {t.theme.name}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3.5">
                  <StatusBadge status={f.status} />
                </td>
                <td className="whitespace-nowrap px-3 py-3.5 text-ink-soft">{format(new Date(f.submittedAt), "d MMM yyyy")}</td>
                <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    <button
                      onClick={() => setOpenId(f.id)}
                      aria-label="View feedback"
                      className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-sunken hover:text-ink"
                    >
                      <Eye size={16} />
                    </button>
                    {canWrite && (
                      <button
                        onClick={() => setConfirm({ ids: [f.id] })}
                        aria-label="Delete feedback"
                        className="rounded-lg p-1.5 text-ink-faint hover:bg-negative-50 hover:text-negative-700"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y divide-surface-line xl:hidden">
        {rows.map((f) => (
          <li key={f.id} className="flex gap-3 px-4 py-4">
            {canWrite && (
              <input
                type="checkbox"
                aria-label="Select feedback"
                checked={selected.has(f.id)}
                onChange={() => toggle(f.id)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-surface-line accent-brand-600"
              />
            )}
<<<<<<< HEAD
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
=======
            <button onClick={() => setOpenId(f.id)} className="min-w-0 flex-1 text-left">
              <p className="line-clamp-3 text-sm text-ink">{f.content}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <SentimentBadge sentiment={f.sentiment} />
                <StatusBadge status={f.status} />
                <Badge>{CHANNEL_LABEL[f.channel]}</Badge>
                {f.themes.slice(0, 2).map((t) => (
                  <Badge key={t.theme.id} className="bg-brand-50 text-brand-700">
                    {t.theme.name}
                  </Badge>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-faint">
                {format(new Date(f.submittedAt), "d MMM yyyy")}
                {f.customerLabel ? ` · ${f.customerLabel}` : ""}
              </p>
            </button>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
          </li>
        ))}
      </ul>

      <AnimatePresence>
        {canWrite && selected.size > 0 && (
          <motion.div
            role="group"
            aria-label="Bulk actions"
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 48, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="fixed inset-x-0 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-2 rounded-2xl border border-surface-line bg-surface-card px-4 py-2.5 shadow-pop lg:bottom-6"
          >
            <span className="text-sm font-semibold text-ink">{selected.size} selected</span>
            <select
              aria-label="New status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as FeedbackStatus)}
              className={cn(selectClass, "h-8 w-auto py-0 text-[13px]")}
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
              loading={busy}
              onClick={() => bulk({ action: "status", ids: [...selected], status: bulkStatus }, "updated")}
            >
              Set status
            </Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirm({ ids: [...selected] })}>
              Delete
            </Button>
            <button
              onClick={() => setSelected(new Set())}
              aria-label="Clear selection"
              className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-sunken hover:text-ink"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <FeedbackPanel ids={rows.map((r) => r.id)} id={openId} canWrite={canWrite} onClose={() => setOpenId(null)} onOpen={setOpenId} />
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && bulk({ action: "delete", ids: confirm.ids }, "deleted")}
        loading={busy}
        title={`Delete ${confirm?.ids.length ?? 0} ${confirm?.ids.length === 1 ? "item" : "items"}?`}
        description="This cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}
