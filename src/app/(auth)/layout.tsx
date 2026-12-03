import Link from "next/link";
import { ThemeToggle } from "@/components/ui/theme";
import { LoopMark } from "@/components/ui/wordmark";

/**
 * Accent colour for the auth screens only. "blue" is the default brand colour (now a deep teal) used across the app; "green" matches an
 * earlier reference design. This is the one line to change.
 */
const ACCENT: "blue" | "green" = "blue";
const GREEN = {
  "--c-brand-50": "236 249 242",
  "--c-brand-100": "211 241 225",
  "--c-brand-500": "83 199 144",
  "--c-brand-600": "52 178 117",
  "--c-brand-700": "38 150 97",
  "--c-brand-solid": "18 130 85",
  "--c-brand-solid-hover": "14 112 73",
} as React.CSSProperties;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={ACCENT === "green" ? GREEN : undefined}
      className="relative flex min-h-screen flex-col items-center justify-center bg-[#F4F6FA] px-4 py-6 dark:bg-navy-950"
    >
      {/* A single static wash of brand colour at the top; nothing moves. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(var(--c-brand-600)/0.09),transparent)]"
        aria-hidden="true"
      />
      <div className="absolute right-4 top-4">
        <ThemeToggle className="rounded-lg p-2 text-ink-soft transition-colors hover:bg-surface-card hover:text-ink" />
      </div>

      <div className="relative w-full max-w-[560px] space-y-5">
        <Link href="/" aria-label="LOOP home" className="flex items-center justify-center gap-2.5 text-ink">
          <LoopMark size={34} />
          <span className="text-2xl font-bold tracking-tight">LOOP</span>
        </Link>
        {children}
      </div>
      <p className="relative mt-6 text-center text-xs text-ink-faint [@media(max-height:780px)]:hidden">
        Understand your customers. Act with confidence.
      </p>
    </div>
  );
}
