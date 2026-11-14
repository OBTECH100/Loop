"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const base =
  "h-14 w-full rounded-xl border border-surface-line bg-surface-card px-4 text-[15px] text-ink shadow-sm transition placeholder:text-ink-faint hover:border-ink-faint/60 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15";

/** Field with a visually hidden label (the placeholder carries the visible hint), a leading icon and an error line. */
export function AuthField({
  id,
  label,
  icon: Icon,
  error,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  error?: string;
  children: (cls: string) => React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="group/field relative">
        <Icon
          size={20}
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint transition-colors group-focus-within/field:text-brand-600"
        />
        {children(cn(base, "pl-12", error && "border-negative-500 focus:border-negative-500 focus:ring-negative-500/15"))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-negative-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function AuthTextInput({
  id,
  label,
  icon,
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; icon: LucideIcon; error?: string }) {
  return (
    <AuthField id={id} label={label} icon={icon} error={error}>
      {(cls) => <input id={id} aria-invalid={!!error || undefined} className={cls} {...props} />}
    </AuthField>
  );
}

export function AuthPasswordInput({
  id,
  label = "Password",
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label?: string; error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <AuthField id={id} label={label} icon={Lock} error={error}>
      {(cls) => (
        <>
          <input id={id} type={show ? "text" : "password"} aria-invalid={!!error || undefined} className={cn(cls, "pr-12")} {...props} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-ink-faint transition-colors hover:text-ink"
          >
            {show ? <Eye size={20} /> : <EyeOff size={20} />}
          </button>
        </>
      )}
    </AuthField>
  );
}
