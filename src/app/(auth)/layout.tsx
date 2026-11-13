import { Wordmark } from "@/components/ui/wordmark";
import { ProductPreview } from "@/components/marketing/product-preview";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-5 py-8 sm:px-12">
        <Wordmark />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-xs text-ink-faint">Understand your customers. Act with confidence.</p>
      </div>
      <aside className="relative hidden overflow-hidden bg-navy-900 lg:block" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_80%_0%,#315BEA55_0%,transparent_70%)]" />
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
