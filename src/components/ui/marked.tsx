import { cn } from "@/lib/utils";

const TONE = { neg: "marked-neg", pos: "marked-pos", neu: "marked-neu" } as const;
export type MarkTone = keyof typeof TONE;

/** Marks text with a highlighter. Use it on what matters in a customer's words. */
export function Marked({ tone = "neu", className, style, children }: { tone?: MarkTone; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <mark className={cn("marked bg-transparent text-inherit", TONE[tone], className)} style={style}>
      {children}
    </mark>
  );
}

export const toneOf = (sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" | null | undefined): MarkTone =>
  sentiment === "NEGATIVE" ? "neg" : sentiment === "POSITIVE" ? "pos" : "neu";
