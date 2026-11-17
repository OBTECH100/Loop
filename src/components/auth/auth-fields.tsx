"use client";

import { useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authButton } from "@/components/auth/auth-styles";
import { cn } from "@/lib/utils";

const pill =
  "h-12 w-full rounded-full border border-transparent bg-surface-card pl-12 pr-5 text-sm text-ink shadow-[0_1px_2px_rgba(16,24,40,0.05),0_8px_18px_-10px_rgba(16,24,40,0.2)] transition duration-200 placeholder:text-ink-soft focus:-translate-y-px focus:border-brand-600/60 focus:outline-none focus:ring-4 focus:ring-brand-600/15";

type Icon = (p: { size?: number; className?: string }) => React.ReactElement;

/** Rounded field with a leading icon. The label is hidden visually (the placeholder shows the hint) but stays for screen readers. */
function Shell({
  id,
  label,
  icon: Icon,
  error,
  children,
}: {
  id: string;
  label: string;
  icon: Icon;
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
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft transition-colors group-focus-within/field:text-brand-600"
        />
        {children(cn(pill, error && "border-negative-500 focus:border-negative-500 focus:ring-negative-500/15"))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 px-4 text-xs font-medium text-negative-700">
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
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; icon: Icon; error?: string }) {
  return (
    <Shell id={id} label={label} icon={icon} error={error}>
      {(cls) => <input id={id} aria-invalid={!!error || undefined} className={cls} {...props} />}
    </Shell>
  );
}

export function AuthPasswordInput({
  id,
  label = "Password",
  icon,
  error,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label?: string; icon: Icon; error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Shell id={id} label={label} icon={icon} error={error}>
      {(cls) => (
        <>
          <input id={id} type={show ? "text" : "password"} aria-invalid={!!error || undefined} className={cn(cls, "pr-12")} {...props} />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
            className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-full text-ink-faint transition-colors hover:text-ink"
          >
            {show ? <Eye size={19} /> : <EyeOff size={19} />}
          </button>
        </>
      )}
    </Shell>
  );
}

/** The one big action button on each screen: gradient pill, gentle shine on hover, arrow that slides in. */
export function AuthButton({ loading, children, className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button type="submit" size="lg" loading={loading} className={cn(authButton, className)} {...props}>
      <span className="relative">{children}</span>
      {!loading && (
        <ArrowRight
          size={17}
          aria-hidden="true"
          className="relative -ml-5 w-0 opacity-0 transition-all duration-200 group-hover:ml-0 group-hover:w-[17px] group-hover:opacity-100"
        />
      )}
    </Button>
  );
}
