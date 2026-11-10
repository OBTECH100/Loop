"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";

export function ReclassifyButton({ id, label = "Reclassify" }: { id: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch<{ result: { outcome: string; error?: string } }>(`/api/feedback/${id}/classify`, { method: "POST" });
      if (r.result.outcome !== "classified") setError(r.result.error ?? "Classification did not complete.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reclassify.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button size="sm" variant="secondary" onClick={run} disabled={busy}>
        <RefreshCw size={14} className={busy ? "animate-spin" : undefined} aria-hidden="true" />
        {busy ? "Working…" : label}
      </Button>
      {error && (
        <span role="alert" className="max-w-xs text-xs text-negative-700">
          {error}
        </span>
      )}
    </span>
  );
}
