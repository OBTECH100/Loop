import { KeyRound, LogIn, ShieldAlert, ShieldCheck, ShieldOff, Smartphone, UserCog, UserMinus, UserPlus, type LucideIcon } from "lucide-react";
import { formatUtc } from "@/lib/format-date";
import type { AuditView } from "@/services/audit.service";

const ICON: Record<string, { icon: LucideIcon; tone: string }> = {
  SIGN_IN: { icon: LogIn, tone: "bg-positive-50 text-positive-700" },
  SIGN_IN_FAILED: { icon: ShieldAlert, tone: "bg-negative-50 text-negative-700" },
  TWO_FACTOR_ENABLED: { icon: ShieldCheck, tone: "bg-positive-50 text-positive-700" },
  TWO_FACTOR_DISABLED: { icon: ShieldOff, tone: "bg-negative-50 text-negative-700" },
  RECOVERY_CODE_USED: { icon: KeyRound, tone: "bg-neutral-50 text-neutral-700" },
  RECOVERY_CODES_REGENERATED: { icon: KeyRound, tone: "bg-brand-50 text-brand-700" },
  PASSWORD_CHANGED: { icon: KeyRound, tone: "bg-brand-50 text-brand-700" },
  PASSWORD_RESET_REQUESTED: { icon: KeyRound, tone: "bg-neutral-50 text-neutral-700" },
  PASSWORD_RESET_COMPLETED: { icon: KeyRound, tone: "bg-brand-50 text-brand-700" },
  PASSWORD_SET_BY_ADMIN: { icon: KeyRound, tone: "bg-brand-50 text-brand-700" },
  SESSION_REVOKED: { icon: Smartphone, tone: "bg-neutral-50 text-neutral-700" },
  OTHER_SESSIONS_REVOKED: { icon: Smartphone, tone: "bg-neutral-50 text-neutral-700" },
  MEMBER_ADDED: { icon: UserPlus, tone: "bg-brand-50 text-brand-700" },
  MEMBER_ROLE_CHANGED: { icon: UserCog, tone: "bg-brand-50 text-brand-700" },
  MEMBER_REMOVED: { icon: UserMinus, tone: "bg-negative-50 text-negative-700" },
};
const FALLBACK = { icon: ShieldCheck, tone: "bg-surface-sunken text-ink-soft" };

/** A readable list of security events. `showWho` adds the person who did it (for the admin's workspace-wide view). */
export function ActivityList({ events, showWho = false, empty = "Nothing recorded yet." }: { events: AuditView[]; showWho?: boolean; empty?: string }) {
  if (!events.length) return <p className="py-6 text-center text-sm text-ink-soft">{empty}</p>;
  return (
    <ul className="divide-y divide-surface-line">
      {events.map((e) => {
        const { icon: Icon, tone } = ICON[e.type] ?? FALLBACK;
        return (
          <li key={e.id} className="flex items-start gap-3 py-3">
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`} aria-hidden="true">
              <Icon size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">
                {e.label}
                {showWho && <span className="font-normal text-ink-soft"> · {e.who}</span>}
              </p>
              {(e.detail || e.device || e.ip) && (
                <p className="truncate text-xs text-ink-soft">{[e.detail, e.device, e.ip].filter(Boolean).join(" · ")}</p>
              )}
            </div>
            <time dateTime={e.at.toISOString()} className="shrink-0 text-xs text-ink-soft">
              {formatUtc(e.at)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
