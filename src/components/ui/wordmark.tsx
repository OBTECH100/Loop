import Link from "next/link";
import { cn } from "@/lib/utils";

/** The mark is an open loop that closes: a ring with a gap, completed by a single blue dot. */
export function LoopMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M20.5 12a8.5 8.5 0 1 1-3-6.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="19.2" cy="4.8" r="2.4" fill="#4B73F0" />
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
      className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", light ? "text-white" : "text-navy-900", className)}
      aria-label="LOOP home"
    >
      <LoopMark />
      {!iconOnly && <span className="text-lg">LOOP</span>}
    </Link>
  );
}
