import { cn } from "@/lib/utils";

// Plain (non-client) module so server components can style links as buttons.
export const buttonVariants = {
  primary: "bg-brand-solid text-white shadow-sm ring-1 ring-inset ring-white/10 hover:bg-brand-solid-hover disabled:bg-brand-solid/50",
  secondary: "border border-surface-line bg-surface-card text-ink shadow-sm hover:bg-surface-sunken disabled:text-ink-faint",
  danger: "border border-negative-500/30 bg-surface-card text-negative-700 hover:bg-negative-50 disabled:opacity-50",
  ghost: "text-ink-soft hover:bg-surface-sunken hover:text-ink disabled:opacity-50",
  ai: "bg-ai-solid text-white shadow-sm ring-1 ring-inset ring-white/10 hover:bg-ai-solid/90 disabled:opacity-50",
};
export const buttonSizes = { sm: "h-8 gap-1.5 px-3 text-[13px]", md: "h-10 gap-2 px-4 text-sm", lg: "h-12 gap-2 px-6 text-[15px]" };

export const buttonClass = (variant: keyof typeof buttonVariants = "primary", size: keyof typeof buttonSizes = "md", extra?: string) =>
  cn(
    "inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors",
    buttonSizes[size],
    buttonVariants[variant],
    extra,
  );
