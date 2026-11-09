import Link from "next/link";
import { cn } from "@/lib/utils";

/** The mark is an open loop that closes — a ring with its gap filled by a smaller dot. */
export function Wordmark({ className, href = "/", light = false }: { className?: string; href?: string; light?: boolean }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", light ? "text-white" : "text-navy-900", className)}
      aria-label="LOOP home"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20.5 12a8.5 8.5 0 1 1-3-6.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="19.2" cy="4.8" r="2.4" fill="#2456E5" />
      </svg>
      <span className="text-lg">LOOP</span>
    </Link>
  );
}
