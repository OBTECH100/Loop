import Link from "next/link";
import { cn } from "@/lib/utils";

/** The mark is an open loop that closes: a bold ring with a gap, and a lighter dot sitting in the gap. */
export function LoopMark({ size = 24, className, tone = "brand" }: { size?: number; className?: string; tone?: "brand" | "white" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M19.88 10.61A8 8 0 1 1 12 4" stroke={tone === "white" ? "#fff" : "#0891B2"} strokeWidth="4.4" strokeLinecap="round" />
      <circle cx="17.14" cy="5.87" r="2.1" fill={tone === "white" ? "#fff" : "#67E8F9"} fillOpacity={tone === "white" ? 0.75 : 1} />
    </svg>
  );
}

export function Wordmark({
  className,
  href = "/",
  light = false,
  iconOnly = false,
}: {
  className?: string;
  href?: string;
  light?: boolean;
  iconOnly?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", light ? "text-white" : "text-ink", className)}
      aria-label="LOOP home"
    >
      <LoopMark />
      {!iconOnly && <span className="text-lg">LOOP</span>}
    </Link>
  );
}
