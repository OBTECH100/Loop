import { Wordmark } from "@/components/ui/wordmark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 py-10">
      <Wordmark className="mb-8" />
      <div className="w-full max-w-md rounded-xl border border-surface-line bg-white p-7 shadow-sm">{children}</div>
    </div>
  );
}
