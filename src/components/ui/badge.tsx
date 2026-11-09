import type { FeedbackStatus, Role, Sentiment } from "@prisma/client";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, SENTIMENT_LABEL, STATUS_LABEL } from "@/lib/labels";

const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium";

export const Badge = ({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) => (
  <span className={cn(base, "bg-surface text-ink-soft", className)} {...p} />
);

export function SentimentBadge({ sentiment }: { sentiment: Sentiment | null }) {
  if (!sentiment) return <Badge className="bg-ai-50 text-ai-700">Awaiting AI</Badge>;
  const tone = {
    POSITIVE: "bg-positive-50 text-positive-700",
    NEUTRAL: "bg-neutral-50 text-neutral-700",
    NEGATIVE: "bg-negative-50 text-negative-700",
  }[sentiment];
  return <Badge className={tone}>{SENTIMENT_LABEL[sentiment]}</Badge>;
}

export function StatusBadge({ status }: { status: FeedbackStatus }) {
  const tone = { NEW: "bg-brand-50 text-brand-700", REVIEWED: "bg-surface text-ink-soft", ACTIONED: "bg-positive-50 text-positive-700" }[
    status
  ];
  return <Badge className={tone}>{STATUS_LABEL[status]}</Badge>;
}

export const RoleBadge = ({ role }: { role: Role }) => (
  <Badge className={role === "ADMIN" ? "bg-navy-900 text-white" : undefined}>{ROLE_LABEL[role]}</Badge>
);
