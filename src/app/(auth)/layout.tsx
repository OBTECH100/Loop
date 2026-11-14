import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AuthHero } from "@/components/auth/auth-hero";
import { AuthPanelHeader } from "@/components/auth/auth-panel-header";
import { ThemeToggle } from "@/components/ui/theme";

/** One rounded card: brand panel on the left (large screens), logo, tabs and the form on the right. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-50/70 p-3 sm:p-6">
      <div
        className="pointer-events-none absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-brand-500/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 -right-24 h-[460px] w-[460px] rounded-full bg-ai-500/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative grid w-full max-w-[1180px] overflow-hidden rounded-[28px] bg-surface-card shadow-[0_40px_90px_-30px_rgba(16,24,40,0.35)] ring-1 ring-surface-line lg:min-h-[780px] lg:grid-cols-[1.08fr_1fr]">
        <AuthHero />
        <main className="relative flex flex-col justify-center px-6 py-14 sm:px-12 xl:px-16">
          <div className="absolute inset-x-5 top-4 flex items-center justify-between sm:inset-x-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-ink-soft transition hover:bg-surface-sunken hover:text-ink"
            >
              <ArrowLeft size={15} aria-hidden="true" /> Home
            </Link>
            <ThemeToggle className="rounded-lg p-2 text-ink-soft transition-colors hover:bg-surface-sunken hover:text-ink" />
          </div>
          <div className="mx-auto w-full max-w-[34rem]">
            <AuthPanelHeader />
            <div className="pt-8">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
