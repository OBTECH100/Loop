"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";

interface BatchResult {
  processed: number;
  classified: number;
  failed: number;
  needsReview: number;
  remaining: number;
}

/** Runs the classification queue in rounds from the browser until it is empty, stalls, or errors. */
export function ClassifyBanner({ pending, needsReview }: { pending: number; needsReview: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    setMsg(null);
    let done = 0,
      failed = 0,
      remaining = pending;
    try {
      for (let round = 0; round < 12 && remaining > 0; round++) {
        const r = await apiFetch<BatchResult>("/api/ai/classify", { method: "POST", body: { limit: 10 } });
        done += r.classified;
        failed += r.failed + r.needsReview;
        remaining = r.remaining;
        setMsg(`Classified ${done}${failed ? `, ${failed} failed` : ""}. ${remaining} left in the queue…`);
        if (r.processed === 0) break;
      }
      setMsg(
        `Classified ${done}${failed ? `; ${failed} failed and will be retried or flagged for review` : ""}.${remaining ? ` ${remaining} still waiting.` : ""}`,
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Classification failed.");
    } finally {
      setBusy(false);
    }
  }

  // Stay mounted while there is a result to show: after the queue drains the page refreshes with pending = 0, and
  // hiding the banner then would make the "Classified N" confirmation vanish the moment it appears.
  if (pending === 0 && needsReview === 0 && !msg && !error) return null;
  return (
    <div
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ai-700/20 bg-ai-50 px-4 py-3 text-sm"
      role="region"
      aria-label="Classification queue"
    >
      <div className="text-ai-700">
        <p className="flex items-center gap-2 font-medium">
          <Sparkles size={16} aria-hidden="true" />
          {pending > 0
            ? `${pending.toLocaleString()} ${pending === 1 ? "item is" : "items are"} waiting for AI classification`
            : "Nothing is waiting"}
          {needsReview > 0 && ` · ${needsReview} need${needsReview === 1 ? "s" : ""} review`}
        </p>
        {msg && (
          <p role="status" className="mt-1 text-ink-soft">
            {msg}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-1 text-negative-700">
            {error}
          </p>
        )}
      </div>
      {pending > 0 && (
        <Button size="sm" onClick={run} disabled={busy}>
          {busy ? "Classifying…" : "Classify now"}
        </Button>
      )}
    </div>
  );
}
