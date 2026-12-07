"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, Bell, BellOff, Check, Inbox, ShieldCheck, Sparkles, Tags, type LucideIcon } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ALERT_KINDS, ALERT_KIND_LABEL, type AlertKind, type AlertSeverity, type AppAlert } from "@/lib/notifications";
import { useNotificationPrefs } from "@/components/notifications/use-notification-prefs";

const KIND_ICON: Record<AlertKind, LucideIcon> = { review: Inbox, spike: Tags, sentiment: BarChart3, classify: Sparkles, admin: ShieldCheck };
const SEVERITY_STYLE: Record<AlertSeverity, { icon: string; label: string }> = {
  critical: { icon: "bg-negative-50 text-negative-700", label: "Needs attention" },
  warning: { icon: "bg-neutral-50 text-neutral-700", label: "Worth a look" },
  info: { icon: "bg-brand-50 text-brand-700", label: "For your information" },
};

type Filter = "all" | "unread";

export function NotificationCenter({ alerts, isAdmin }: { alerts: AppAlert[]; isAdmin: boolean }) {
  const { muted, read, ready, toggleMute, markRead } = useNotificationPrefs();
  const [filter, setFilter] = useState<Filter>("all");

  const kinds = ALERT_KINDS.filter((k) => isAdmin || k.kind !== "admin");
  const visible = useMemo(() => alerts.filter((a) => !muted.includes(a.kind)), [alerts, muted]);
  const unread = visible.filter((a) => !read.includes(a.id));
  const shown = filter === "unread" ? unread : visible;
  const hiddenCount = alerts.length - visible.length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-label="Alerts" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter alerts" className="inline-flex gap-1 rounded-lg bg-surface-sunken p-1">
            {(["all", "unread"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={cn(
                  "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                  filter === f ? "bg-surface-card text-ink shadow-sm" : "text-ink-soft hover:text-ink",
                )}
              >
                {f === "all" ? `All (${visible.length})` : `Unread (${ready ? unread.length : visible.length})`}
              </button>
            ))}
          </div>
          <Button variant="secondary" size="sm" disabled={unread.length === 0} onClick={() => markRead(unread.map((a) => a.id))}>
            <Check size={14} aria-hidden="true" /> Mark all as read
          </Button>
        </div>

        {shown.length === 0 ? (
          <Card>
            <EmptyState
              title={filter === "unread" ? "No unread alerts" : "You are all caught up"}
              description={
                hiddenCount > 0
                  ? `${hiddenCount} ${hiddenCount === 1 ? "alert is" : "alerts are"} hidden because that type is muted.`
                  : "New spikes, sentiment shifts and feedback to review will show up here."
              }
            />
          </Card>
        ) : (
          <ul className="space-y-3">
            {shown.map((a) => {
              const Icon = KIND_ICON[a.kind];
              const sev = SEVERITY_STYLE[a.severity];
              const isRead = read.includes(a.id);
              return (
                <li key={a.id}>
                  <Card className={cn("flex items-start gap-4 p-4 transition-colors", isRead && "bg-surface/60")}>
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", sev.icon)}>
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={a.href} onClick={() => markRead([a.id])} className="font-semibold text-ink hover:text-brand-700">
                          {a.title}
                        </Link>
                        {!isRead && <span className="h-2 w-2 rounded-full bg-brand-600" role="img" aria-label="Unread" />}
                      </div>
                      <p className="mt-0.5 text-sm text-ink-soft">{a.body}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge>{ALERT_KIND_LABEL[a.kind]}</Badge>
                        <span className="text-xs text-ink-faint">{sev.label}</span>
                      </div>
                    </div>
                    {!isRead && (
                      <button
                        onClick={() => markRead([a.id])}
                        className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-ink-soft hover:bg-surface-sunken hover:text-ink"
                      >
                        Mark read
                      </button>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside aria-label="Alert preferences">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <Bell size={16} aria-hidden="true" /> Alert types
          </h2>
          <p className="mt-1 text-sm text-ink-soft">Choose which alerts appear here and on the bell. Saved in this browser only.</p>
          <ul className="mt-4 space-y-4">
            {kinds.map((k) => {
              const on = !muted.includes(k.kind);
              const id = `alert-kind-${k.kind}`;
              return (
                <li key={k.kind} className="flex items-start gap-3">
                  <input
                    id={id}
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleMute(k.kind)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-surface-line accent-brand-solid"
                  />
                  <label htmlFor={id} className="min-w-0 text-sm">
                    <span className="block font-medium text-ink">{k.label}</span>
                    <span className="block text-ink-soft">{k.description}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {muted.length > 0 && (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-ink-faint">
              <BellOff size={13} aria-hidden="true" /> {muted.length} {muted.length === 1 ? "type is" : "types are"} muted
            </p>
          )}
        </Card>
      </aside>
    </div>
  );
}
