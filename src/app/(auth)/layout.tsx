import { ThemeToggle } from "@/components/ui/theme";
import { Wordmark } from "@/components/ui/wordmark";

/**
 * Accent colour for the auth screens only. "blue" is the LOOP brand colour used across the app; "green" matches the
 * reference design. This is the one line to change.
 */
const ACCENT: "blue" | "green" = "blue";
const GREEN = {
  "--c-brand-50": "236 249 242",
  "--c-brand-100": "211 241 225",
  "--c-brand-500": "83 199 144",
  "--c-brand-600": "52 178 117",
  "--c-brand-700": "38 150 97",
} as React.CSSProperties;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={ACCENT === "green" ? GREEN : undefined}
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(180deg,#EEF2FF_0%,#E2E8F0_100%)] px-4 py-8 dark:bg-none dark:bg-navy-950"
    >
      {/* Two soft colour glows that drift slowly behind the card. */}
      <div
        className="pointer-events-none absolute -left-24 top-8 h-72 w-72 animate-drift rounded-full bg-brand-500/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 animate-drift-slow rounded-full bg-ai-500/20 blur-3xl"
        aria-hidden="true"
      />
      <div className="absolute inset-x-5 top-4 flex items-center justify-between">
        <Wordmark className="text-ink" />
        <ThemeToggle className="rounded-lg p-2 text-ink-soft transition-colors hover:bg-surface-card/70 hover:text-ink" />
      </div>
      <div className="relative flex w-full justify-center pt-8 sm:pt-0">{children}</div>
    </div>
  );
}
