import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Insight, Priority, Severity } from "@/services/insights.service";

const SEVERITY: Record<Severity, { label: string; chip: string; Icon: typeof Info }> = {
  high: { label: "Needs attention", chip: "bg-negative-50 text-negative-700", Icon: AlertTriangle },
  medium: { label: "Worth a look", chip: "bg-neutral-50 text-neutral-700", Icon: TrendingUp },
  good: { label: "Good news", chip: "bg-positive-50 text-positive-700", Icon: CheckCircle2 },
  info: { label: "For your information", chip: "bg-brand-50 text-brand-700", Icon: Info },
};

export function InsightItem({ insight }: { insight: Insight }) {
  const { label, chip, Icon } = SEVERITY[insight.severity];
  return (
    <li className="flex gap-3 px-5 py-3.5">
      <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", chip)} aria-hidden="true">
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">
          {insight.title} <span className="sr-only">({label})</span>
        </p>
        <p className="mt-0.5 text-sm text-ink-soft">{insight.detail}</p>
      </div>
      {insight.href && (
        <Link href={insight.href} className="shrink-0 self-center text-sm font-medium text-brand-600 hover:underline">
          View
        </Link>
      )}
    </li>
  );
}

export function PriorityList({ priorities }: { priorities: Priority[] }) {
  return (
    <ol className="divide-y divide-surface-line">
      {priorities.map((p) => (
        <li key={p.themeId} className="flex items-start gap-4 px-5 py-3.5">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-semibold text-white"
            aria-label={`Priority ${p.rank}`}
          >
            {p.rank}
          </span>
          <div className="min-w-0 flex-1">
            <Link href={`/themes/${p.themeId}`} className="font-medium text-ink hover:underline">
              {p.name}
            </Link>
            <p className="mt-0.5 text-sm text-ink-soft">{p.why}</p>
          </div>
          <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-sm tabular-nums text-ink-soft" title="Priority score">
            {p.score}
          </span>
        </li>
      ))}
    </ol>
  );
}
