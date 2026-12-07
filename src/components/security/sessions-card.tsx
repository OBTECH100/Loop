"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Laptop } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { TimeAgo } from "@/components/security/time-ago";
import { apiFetch, ClientApiError } from "@/lib/client-api";

export interface SessionRow {
  id: string;
  device: string;
  ip: string;
  lastSeenAt: string;
  current: boolean;
}

export function SessionsCard({ sessions }: { sessions: SessionRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key);
    try {
      await action();
      toast({ tone: "success", title: success });
      router.refresh();
    } catch (err) {
      toast({ tone: "error", title: err instanceof ClientApiError ? err.message : "Could not reach the server. Try again." });
    } finally {
      setBusy(null);
    }
  }
  const others = sessions.filter((s) => !s.current).length;

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Where you’re signed in</h2>
          <p className="text-sm text-ink-soft">If you don’t recognise a device, sign it out and change your password.</p>
        </div>
        {others > 0 && (
          <Button variant="secondary" size="sm" loading={busy === "all"} onClick={() => run("all", () => apiFetch("/api/security/sessions/revoke-others", { method: "POST" }), "Signed out of your other devices")}>
            Sign out all other devices
          </Button>
        )}
      </div>
      <ul className="mt-4 divide-y divide-surface-line">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-ink-soft" aria-hidden="true">
              <Laptop size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                {s.device}
                {s.current && <Badge className="bg-positive-50 text-positive-700">This device</Badge>}
              </p>
              <p className="text-xs text-ink-soft">
                {s.ip ? `${s.ip} · ` : ""}Last active <TimeAgo iso={s.lastSeenAt} />
              </p>
            </div>
            {!s.current && (
              <Button variant="danger" size="sm" loading={busy === s.id} onClick={() => run(s.id, () => apiFetch(`/api/security/sessions/${s.id}`, { method: "DELETE" }), "Device signed out")}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
