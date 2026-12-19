import type { FeedbackStatus, Role, Sentiment } from "@prisma/client";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, SENTIMENT_LABEL, STATUS_LABEL } from "@/lib/labels";

const base = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ring-surface-line/60";

export const Badge = ({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn(base, "bg-surface-sunken text-ink-soft", className)} {...p} />
);

const SENTIMENT_TONE = {
  POSITIVE: { chip: "bg-positive-50 text-positive-700", dot: "bg-positive-500" },
  NEUTRAL: { chip: "bg-neutral-50 text-neutral-700", dot: "bg-neutral-500" },
  NEGATIVE: { chip: "bg-negative-50 text-negative-700", dot: "bg-negative-500" },
} as const;

export function SentimentBadge({ sentiment }: { sentiment: Sentiment | null }) {
  if (!sentiment) return <Badge className="bg-ai-50 text-ai-700">Awaiting AI</Badge>;
  const t = SENTIMENT_TONE[sentiment];
  return (
    <Badge className={t.chip}>
      <span className={cn("h-1.5 w-1.5 rounded-full", t.dot)} aria-hidden="true" />
      {SENTIMENT_LABEL[sentiment]}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: FeedbackStatus }) {
  const tone = {
    NEW: "bg-brand-50 text-brand-700",
    REVIEWED: "bg-surface-sunken text-ink-soft",
    ACTIONED: "bg-positive-50 text-positive-700",
  }[status];
  return <Badge className={tone}>{STATUS_LABEL[status]}</Badge>;
}

export const RoleBadge = ({ role }: { role: Role }) => (
  <Badge className={role === "ADMIN" ? "bg-ink text-surface-card" : role === "ANALYST" ? "bg-brand-50 text-brand-700" : undefined}>
    {ROLE_LABEL[role]}
  </Badge>
);

export const AiBadge = ({ children = "AI" }: { children?: React.ReactNode }) => <Badge className="bg-ai-50 text-ai-700">{children}</Badge>;
