import { Wordmark } from "@/components/ui/wordmark";
import { AuthShowcase } from "@/components/auth/auth-showcase";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex flex-col bg-white px-5 py-8 sm:px-12">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(60%_100%_at_50%_0%,#EEF2FF_0%,transparent_100%)] lg:hidden" />
        <Wordmark className="relative" />
        <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="relative text-xs text-ink-faint">Understand your customers. Act with confidence.</p>
      </div>
      <aside className="hidden lg:block">
        <AuthShowcase />
      </aside>
    </div>
  );
}
