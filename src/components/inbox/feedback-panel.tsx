"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ChevronDown, ChevronUp, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/dialog";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/card";
import { selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/client-api";
import { CHANNEL_LABEL, STATUSES, STATUS_LABEL } from "@/lib/labels";
import type { Channel, FeedbackStatus, Sentiment } from "@prisma/client";

interface Detail {
  id: string;
  content: string;
  channel: Channel;
  customerLabel: string | null;
  status: FeedbackStatus;
  sentiment: Sentiment | null;
  sentimentScore: number | null;
  featureArea: string | null;
  explanation: string | null;
  submittedAt: string;
  createdAt: string;
  themes: { theme: { id: string; name: string } }[];
}
interface Related {
  id: string;
  content: string;
  sentiment: Sentiment | null;
  submittedAt: string;
}

/** Slide-over detail view. It loads the record from the real API, so what you see is what is stored. */
export function FeedbackPanel({
  id,
  ids = [],
  canWrite,
  onClose,
  onOpen,
}: {
  id: string | null;
  /** Visible rows in order, so you can step through them with the arrow keys or J and K. */
  ids?: string[];
  canWrite: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [related, setRelated] = useState<Related[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const idx = id ? ids.indexOf(id) : -1;
  const step = (d: 1 | -1) => {
    const next = ids[idx + d];
    if (next) onOpen(next);
  };

  useEffect(() => {
    if (!id || idx < 0) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/input|textarea|select/i.test(t.tagName) || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        const n = ids[idx + 1];
        if (n) onOpen(n);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        const n = ids[idx - 1];
        if (n) onOpen(n);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [id, idx, ids, onOpen]);

  useEffect(() => {
    if (!id) return;
    let live = true;
    setDetail(null);
    setRelated([]);
    setError(null);
    (async () => {
      try {
        const d = await apiFetch<Detail>(`/api/feedback/${id}`);
        if (!live) return;
        setDetail(d);
        const themeId = d.themes[0]?.theme.id;
        if (themeId) {
          const r = await apiFetch<{ items: Related[] }>(`/api/feedback?theme=${encodeURIComponent(themeId)}&pageSize=6`);
          if (live) setRelated(r.items.filter((x) => x.id !== id).slice(0, 4));
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : "Could not load this feedback.");
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  async function reclassify() {
    if (!detail) return;
    setSaving(true);
    try {
      await apiFetch("/api/feedback/classify", { method: "POST", body: { ids: [detail.id] } });
      setDetail(await apiFetch<Detail>(`/api/feedback/${detail.id}`));
      toast({ tone: "success", title: "Classified with AI" });
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Could not classify", description: e instanceof Error ? e.message : undefined });
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(status: FeedbackStatus) {
    if (!detail) return;
    setSaving(true);
    try {
      await apiFetch(`/api/feedback/${detail.id}`, { method: "PATCH", body: { status } });
      setDetail({ ...detail, status });
      toast({ tone: "success", title: "Status updated", description: STATUS_LABEL[status] });
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Could not update status", description: e instanceof Error ? e.message : undefined });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={!!id}
      onClose={onClose}
      title="Feedback details"
      footer={
        detail && (
          <Link
            href={`/inbox/${detail.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
          >
            <ExternalLink size={14} aria-hidden="true" /> Open full page
          </Link>
        )
      }
    >
      {idx >= 0 && ids.length > 1 && (
        <div className="mb-4 flex items-center justify-between rounded-lg bg-surface-sunken px-3 py-1.5 text-xs text-ink-soft">
          <span>
            {idx + 1} of {ids.length} on this page <span className="hidden sm:inline">· use ↑ ↓ or J K</span>
          </span>
          <span className="flex gap-1">
            <button
              onClick={() => step(-1)}
              disabled={idx === 0}
              aria-label="Previous feedback"
              className="rounded p-1 hover:bg-surface-card disabled:opacity-40"
            >
              <ChevronUp size={15} />
            </button>
            <button
              onClick={() => step(1)}
              disabled={idx === ids.length - 1}
              aria-label="Next feedback"
              className="rounded p-1 hover:bg-surface-card disabled:opacity-40"
            >
              <ChevronDown size={15} />
            </button>
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          {error}
        </p>
      )}
      {!detail && !error && (
        <div className="space-y-4" role="status" aria-label="Loading feedback">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}
      {detail && (
        <div className="space-y-6">
          <blockquote className="whitespace-pre-wrap border-l-2 border-brand-600 pl-4 text-[15px] leading-relaxed text-ink">
            {detail.content}
          </blockquote>

          <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-3 text-sm">
            <dt className="text-ink-soft">Customer</dt>
            <dd className="text-ink">{detail.customerLabel ?? "Not recorded"}</dd>
            <dt className="text-ink-soft">Channel</dt>
            <dd className="text-ink">{CHANNEL_LABEL[detail.channel]}</dd>
            <dt className="text-ink-soft">Submitted</dt>
            <dd className="text-ink">{format(new Date(detail.submittedAt), "d MMMM yyyy")}</dd>
            <dt className="text-ink-soft">Feature area</dt>
            <dd className="text-ink">{detail.featureArea ?? "Not classified yet"}</dd>
          </dl>

          <section aria-labelledby="ai-h" className="rounded-xl border border-ai-500/20 bg-ai-50/60 p-4">
            <div className="flex items-center justify-between">
              <h3 id="ai-h" className="flex items-center gap-1.5 text-sm font-semibold text-ai-700">
                <Sparkles size={14} aria-hidden="true" /> AI sentiment analysis
              </h3>
              <SentimentBadge sentiment={detail.sentiment} />
            </div>
            {detail.sentiment ? (
              <div className="mt-3 space-y-2 text-sm">
                {detail.sentimentScore !== null && (
                  <p className="text-ink">
                    Sentiment score <span className="font-semibold">{detail.sentimentScore.toFixed(2)}</span>
                  </p>
                )}
                {detail.explanation && <p className="text-ink-soft">{detail.explanation}</p>}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">This item has not been classified yet. Use the button below to label it with AI.</p>
            )}
            <Button variant="secondary" size="sm" className="mt-3" disabled={saving} onClick={reclassify} title="Label this item again with AI">
              <RefreshCw size={13} aria-hidden="true" /> Reclassify
            </Button>
          </section>

          <section aria-labelledby="themes-h">
            <h3 id="themes-h" className="mb-2 text-sm font-semibold text-ink">
              Detected themes
            </h3>
            {detail.themes.length ? (
              <div className="flex flex-wrap gap-1.5">
                {detail.themes.map((t) => (
                  <Link key={t.theme.id} href={`/themes/${t.theme.id}`}>
                    <Badge className="bg-brand-50 text-brand-700 hover:bg-brand-100">{t.theme.name}</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">None assigned yet.</p>
            )}
          </section>

          <section aria-labelledby="status-h">
            <h3 id="status-h" className="mb-2 text-sm font-semibold text-ink">
              Status
            </h3>
            {canWrite ? (
              <select
                value={detail.status}
                disabled={saving}
                onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
                aria-label="Status"
                className={cn(selectClass, "max-w-[12rem]")}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            ) : (
              <Badge>{STATUS_LABEL[detail.status]}</Badge>
            )}
          </section>

          {related.length > 0 && (
            <section aria-labelledby="rel-h">
              <h3 id="rel-h" className="mb-2 text-sm font-semibold text-ink">
                Related feedback
              </h3>
              <ul className="divide-y divide-surface-line rounded-xl border border-surface-line">
                {related.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => onOpen(r.id)}
                      className="flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left hover:bg-surface"
                    >
                      <span className="line-clamp-2 text-sm text-ink">{r.content}</span>
                      <SentimentBadge sentiment={r.sentiment} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}
