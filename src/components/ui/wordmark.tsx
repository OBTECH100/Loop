import Link from "next/link";
import { cn } from "@/lib/utils";

/** The mark is an open loop that closes: a bold ring with a gap, and a lighter dot sitting in the gap. */
export function LoopMark({ size = 24, className, tone = "brand" }: { size?: number; className?: string; tone?: "brand" | "white" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="loop-mark-g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4B7BFF" />
          <stop offset="1" stopColor="#2347D4" />
        </linearGradient>
      </defs>
      <path
        d="M19.88 10.61A8 8 0 1 1 12 4"
        stroke={tone === "white" ? "#fff" : "url(#loop-mark-g)"}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <circle cx="17.14" cy="5.87" r="2.1" fill={tone === "white" ? "#fff" : "#8FB0FF"} fillOpacity={tone === "white" ? 0.75 : 1} />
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
