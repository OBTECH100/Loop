import { Wordmark } from "@/components/ui/wordmark";
import { ThemeToggle } from "@/components/ui/theme";
import { ProductPreview } from "@/components/marketing/product-preview";
import { Reveal } from "@/components/marketing/reveal";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Wordmark />
          <ThemeToggle />
        </div>
        <Reveal className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</Reveal>
        <p className="text-xs text-ink-faint">Understand your customers. Act with confidence.</p>
      </div>
      <aside className="relative hidden overflow-hidden bg-navy-900 lg:block" aria-hidden="true">
        <div className="absolute -left-20 top-10 h-96 w-96 animate-drift rounded-full bg-brand-600/35 blur-3xl" />
        <div className="absolute -right-10 bottom-0 h-96 w-96 animate-drift rounded-full bg-ai-500/25 blur-3xl [animation-delay:-9s]" />
        <svg viewBox="0 0 400 400" className="absolute -right-24 -top-24 h-[28rem] w-[28rem] animate-spin-slow text-white/10">
          <circle cx="200" cy="200" r="170" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 10" />
          <circle cx="200" cy="200" r="120" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2 12" />
        </svg>
        <div className="relative flex h-full flex-col justify-center px-12">
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-white">
            Close the loop on what your customers are really saying.
          </h2>
          <p className="mt-3 max-w-md text-navy-200">One inbox, clear themes, and answers backed by real feedback.</p>
          <div className="mt-10 max-w-xl opacity-95">
            <ProductPreview compact />
          </div>
        </div>
      </aside>
    </div>
  );
}
