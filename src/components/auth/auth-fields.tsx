"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authButton } from "@/components/auth/auth-styles";
import { cn } from "@/lib/utils";

const input =
  "h-11 w-full rounded-lg border border-surface-line bg-surface-card pl-10 pr-3.5 text-sm text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition placeholder:text-ink-faint hover:border-ink-faint/50 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15";

/** A labelled field: visible label (with an optional action on the right), icon, control, then hint or error. */
function Shell({
  id,
  label,
  icon: Icon,
  error,
  hint,
  action,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  error?: string;
  hint?: string;
  action?: React.ReactNode;
  children: (cls: string) => React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {action}
      </div>
      <div className="group/field relative">
        <Icon
          size={17}
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint transition-colors group-focus-within/field:text-brand-600"
        />
        {children(cn(input, error && "border-negative-500 focus:border-negative-500 focus:ring-negative-500/15"))}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-negative-700">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-ink-faint">{hint}</p>
      )}
    </div>
  );
}

type Common = { id: string; label: string; icon: LucideIcon; error?: string; hint?: string; action?: React.ReactNode };

export function AuthTextInput({ id, label, icon, error, hint, action, ...props }: React.InputHTMLAttributes<HTMLInputElement> & Common) {
  return (
    <Shell id={id} label={label} icon={icon} error={error} hint={hint} action={action}>
      {(cls) => <input id={id} aria-invalid={!!error || undefined} className={cls} {...props} />}
    </Shell>
  );
}

export function AuthPasswordInput({
  id,
  label = "Password",
  icon = Lock,
  error,
  hint,
  action,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & Omit<Common, "label" | "icon"> & { label?: string; icon?: LucideIcon }) {
  const [show, setShow] = useState(false);
  return (
    <Shell id={id} label={label} icon={icon} error={error} hint={hint} action={action}>
      {(cls) => (
        <>
          <input id={id} type={show ? "text" : "password"} aria-invalid={!!error || undefined} className={cn(cls, "pr-11")} {...props} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-ink-faint transition-colors hover:text-ink"
          >
            {show ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </>
      )}
    </Shell>
  );
}

/** The one action button on each screen: solid, full width, no effects. */
export function AuthButton({ loading, children, className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button type="submit" size="lg" loading={loading} className={cn(authButton, className)} {...props}>
      {children}
    </Button>
  );
}
