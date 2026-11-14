import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SpotlightGlow } from "@/components/ui/spotlight";

export interface ThemeCardData {
  id: string;
  name: string;
  description: string | null;
  count: number;
  positive: number;
  neutral: number;
  negative: number;
  previousCount: number;
  changePct: number | null;
  direction: "up" | "down" | "flat" | "new";
  spike: boolean;
}

export function ThemeCard({ t }: { t: ThemeCardData }) {
  const classified = t.positive + t.neutral + t.negative;
  const seg = (n: number) => (classified ? (n / classified) * 100 : 0);
  const Arrow = t.direction === "up" || t.direction === "new" ? ArrowUpRight : t.direction === "down" ? ArrowDownRight : Minus;
  const tone =
    t.direction === "up" || t.direction === "new" ? "text-negative-700" : t.direction === "down" ? "text-positive-700" : "text-ink-soft";
  return (
    <Link
      href={`/themes/${t.id}`}
      className="group group/spot relative flex h-full flex-col overflow-hidden rounded-xl border border-surface-line bg-surface-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand-500/40 hover:shadow-pop"
    >
      <SpotlightGlow />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-ink group-hover:text-brand-700">{t.name}</h3>
        <div className="flex shrink-0 gap-1">
          {t.spike && <Badge className="bg-negative-50 text-negative-700">Spike</Badge>}
          {t.direction === "new" && !t.spike && <Badge className="bg-ai-50 text-ai-700">New</Badge>}
        </div>
      </div>
      <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-ink-soft">{t.description ?? "No description yet."}</p>

      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-2xl font-semibold tracking-tight text-ink">{t.count.toLocaleString()}</p>
          <p className="text-xs text-ink-soft">{t.count === 1 ? "feedback record" : "feedback records"}</p>
        </div>
        <p className={cn("flex items-center gap-1 text-xs font-medium", tone)}>
          <Arrow size={14} aria-hidden="true" />
          {t.direction === "new"
            ? "New this period"
            : t.changePct === null
              ? "No prior data"
              : `${t.changePct > 0 ? "+" : ""}${t.changePct}%`}
        </p>
      </div>

      <div className="mt-4">
        {classified ? (
          <>
            <div
              className="flex h-2 overflow-hidden rounded-full bg-surface-sunken"
              role="img"
              aria-label={`Sentiment: ${t.positive} positive, ${t.neutral} neutral, ${t.negative} negative`}
            >
              <span className="bg-positive-500" style={{ width: `${seg(t.positive)}%` }} />
              <span className="bg-neutral-500" style={{ width: `${seg(t.neutral)}%` }} />
              <span className="bg-negative-500" style={{ width: `${seg(t.negative)}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">
              {t.positive} positive · {t.neutral} neutral · {t.negative} negative
            </p>
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-ink-faint">
            <Sparkles size={12} aria-hidden="true" /> No classified feedback in this period
          </p>
        )}
      </div>
    </Link>
  );
}
