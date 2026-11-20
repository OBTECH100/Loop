import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedValue, Sparkline } from "@/components/ui/motion";
import { SpotlightGlow } from "@/components/ui/spotlight";

/** `goodWhen` says which direction is good news, so a rise in negative feedback is shown in red. */
export function Kpi({
  label,
  value,
  hint,
  delta,
  unit = "%",
  goodWhen = "neutral",
  icon: Icon,
  href,
  tone = "brand",
  spark,
}: {
  label: string;
  value: string;
  hint?: string;
  delta?: number | null;
  unit?: string;
  goodWhen?: "up" | "down" | "neutral";
  icon?: LucideIcon;
  href?: string;
  tone?: "brand" | "negative" | "ai" | "neutral";
  /** Optional daily values drawn as a small trend line. */
  spark?: number[];
}) {
  const hasDelta = delta !== null && delta !== undefined;
  const dir = !hasDelta || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const color = dir === "flat" || goodWhen === "neutral" ? "text-ink-soft" : dir === goodWhen ? "text-positive-700" : "text-negative-700";
  const Arrow = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  const iconTone = {
    brand: "bg-brand-50 text-brand-600",
    negative: "bg-negative-50 text-negative-700",
    ai: "bg-ai-50 text-ai-700",
    neutral: "bg-neutral-50 text-neutral-700",
  }[tone];

  const body = (
    <>
      <SpotlightGlow />
      <div className="flex items-start justify-between">
        <p className="text-sm text-ink-soft">{label}</p>
        {Icon && (
          <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", iconTone)}>
            <Icon size={16} aria-hidden="true" />
          </span>
        )}
      </div>
      <AnimatedValue value={value} className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:mt-3 sm:text-3xl" />
      <p className={cn("mt-2 flex items-center gap-1 text-xs", color)}>
        {hasDelta ? (
          <>
            <Arrow size={14} aria-hidden="true" />
            <span>
              {delta > 0 ? "+" : ""}
              {delta}
              {unit === "%" ? "%" : ` ${unit}`} vs previous period
            </span>
          </>
        ) : (
          <span className="text-ink-faint">{hint ?? "No previous period to compare"}</span>
        )}
      </p>
      {spark && (
        <Sparkline
          values={spark}
          color={tone === "negative" ? "#E05252" : tone === "ai" ? "#8B5CF6" : "#315BEA"}
          className="mt-3 h-7 w-full"
        />
      )}
    </>
  );
  const cls = "group/spot relative block overflow-hidden rounded-xl border border-surface-line bg-surface-card p-4 shadow-card sm:p-5";
  return href ? (
    <Link href={href} className={cn(cls, "transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-500/40 hover:shadow-pop")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
