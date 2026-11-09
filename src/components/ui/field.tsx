import { cn } from "@/lib/utils";

export const inputClass =
  "w-full rounded-lg border border-surface-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand-600 disabled:bg-surface disabled:text-ink-faint";

export function Field({
  label,
  error,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-ink-faint">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-negative-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormAlert({ message, tone = "error" }: { message: string | null; tone?: "error" | "success" }) {
  if (!message) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg px-3 py-2 text-sm",
        tone === "error" ? "bg-negative-50 text-negative-700" : "bg-positive-50 text-positive-700",
      )}
    >
      {message}
    </p>
  );
}
