"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { selectClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/client-api";
import { STATUSES, STATUS_LABEL } from "@/lib/labels";
import type { FeedbackStatus } from "@prisma/client";

/** Status select and delete for one feedback record, used on the full detail page. */
export function FeedbackActions({ id, status, redirectOnDelete }: { id: string; status: FeedbackStatus; redirectOnDelete?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast({ tone: "success", title: ok });
      if (redirectOnDelete && ok === "Feedback deleted") router.push(redirectOnDelete);
      else start(() => router.refresh());
    } catch (e) {
      toast({ tone: "error", title: "That did not work", description: e instanceof Error ? e.message : "Failed." });
    } finally {
      setConfirm(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor={`status-${id}`}>
        Status
      </label>
      <select
        id={`status-${id}`}
        value={status}
        disabled={pending}
        onChange={(e) =>
          run(() => apiFetch(`/api/feedback/${id}`, { method: "PATCH", body: { status: e.target.value } }), "Status updated")
        }
        className={cn(selectClass, "h-8 w-auto py-0 text-[13px]")}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <Button variant="danger" size="sm" aria-label="Delete feedback" disabled={pending} onClick={() => setConfirm(true)}>
        <Trash2 size={14} aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => run(() => apiFetch(`/api/feedback/${id}`, { method: "DELETE" }), "Feedback deleted")}
        title="Delete this feedback?"
        description="This cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}
