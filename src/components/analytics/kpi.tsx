import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** `goodWhen` says which direction is good news, so a rise in negative feedback is shown in red. */
export function Kpi({
  label,
  value,
  hint,
  delta,
  unit = "%",
  goodWhen = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  delta?: number | null;
  unit?: string;
  goodWhen?: "up" | "down" | "neutral";
}) {
  const hasDelta = delta !== null && delta !== undefined;
  const dir = !hasDelta || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const tone = dir === "flat" || goodWhen === "neutral" ? "text-ink-soft" : dir === goodWhen ? "text-positive-700" : "text-negative-700";
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus;
  return (
    <Card className="p-5">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">{value}</p>
      <p className={cn("mt-2 flex items-center gap-1 text-xs", tone)}>
        {hasDelta ? (
          <>
            <Icon size={14} aria-hidden="true" />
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
    </Card>
  );
}
