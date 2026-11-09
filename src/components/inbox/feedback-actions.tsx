"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { STATUSES, STATUS_LABEL } from "@/lib/labels";
import type { FeedbackStatus } from "@prisma/client";

export function FeedbackActions({ id, status }: { id: string; status: FeedbackStatus }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      start(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`status-${id}`}>
          Status
        </label>
        <select
          id={`status-${id}`}
          value={status}
          disabled={pending}
          onChange={(e) => run(() => apiFetch(`/api/feedback/${id}`, { method: "PATCH", body: { status: e.target.value } }))}
          className="h-8 rounded-lg border border-surface-line bg-white px-2 text-sm"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <Button
          variant="danger"
          size="sm"
          aria-label="Delete feedback"
          disabled={pending}
          onClick={() => {
            if (confirm("Delete this feedback? This cannot be undone.")) run(() => apiFetch(`/api/feedback/${id}`, { method: "DELETE" }));
          }}
        >
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-negative-700">
          {error}
        </p>
      )}
    </div>
  );
}
