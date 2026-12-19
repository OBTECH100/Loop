"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Check, Copy, KeyRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RoleBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/client-api";
import type { Role } from "@prisma/client";

export interface ResetRequest {
  id: string;
  createdAt: string;
  user: { id: string; name: string; email: string; role: Role };
}

/** People who used "Forgot Password". Setting a temporary password closes the request; the password is shown once. */
export function ResetRequestsPanel({ requests }: { requests: ResetRequest[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ name: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function reset(r: ResetRequest) {
    setBusy(r.id);
    try {
      const out = await apiFetch<{ temporaryPassword: string; user: { name: string; email: string } }>(
        `/api/workspaces/password-resets/${r.id}`,
        { method: "POST" },
      );
      setIssued({ name: out.user.name, email: out.user.email, password: out.temporaryPassword });
      setCopied(false);
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Could not set a password", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(null);
    }
  }
  async function dismiss(r: ResetRequest) {
    setBusy(r.id);
    try {
      await apiFetch(`/api/workspaces/password-resets/${r.id}`, { method: "DELETE" });
      toast({ tone: "success", title: "Request dismissed", description: r.user.email });
      router.refresh();
    } catch (e) {
      toast({ tone: "error", title: "Could not dismiss", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(null);
    }
  }
  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ tone: "error", title: "Could not copy", description: "Select the password and copy it manually." });
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-surface-line px-5 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <KeyRound size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Password reset requests</h2>
          <p className="text-[13px] text-ink-soft">
            People who used Forgot Password. LOOP cannot send email yet, so you set a temporary password for them.
          </p>
        </div>
      </div>
      {requests.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-soft">No one is waiting for a password reset.</p>
      ) : (
        <ul className="divide-y divide-surface-line">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <span className="truncate">{r.user.name}</span> <RoleBadge role={r.user.role} />
                </p>
                <p className="truncate text-xs text-ink-faint">
                  {r.user.email} · asked {formatDistanceToNow(new Date(r.createdAt), { addSuffix: true })}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => dismiss(r)}>
                  Dismiss
                </Button>
                <Button size="sm" loading={busy === r.id} onClick={() => reset(r)}>
                  Set temporary password
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={!!issued}
        onClose={() => setIssued(null)}
        title="Temporary password"
        description={issued ? `For ${issued.name} (${issued.email})` : undefined}
        className="sm:max-w-md"
      >
        {issued && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-sunken px-4 py-3">
              <code className="select-all font-mono text-lg font-semibold tracking-wide text-ink">{issued.password}</code>
              <Button size="sm" variant="secondary" onClick={copy} aria-label="Copy temporary password">
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="text-sm text-ink-soft">
              <strong className="text-ink">This is the only time it is shown.</strong> Share it with them privately. Their old password no
              longer works, and they can set their own in Settings once they are logged in.
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setIssued(null)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}
