import { cn } from "@/lib/utils";

// Plain (non-client) module so server components can style links as buttons.
export const buttonVariants = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-500 disabled:bg-brand-600/50",
  secondary: "border border-surface-line bg-white text-ink shadow-sm hover:bg-surface-sunken disabled:text-ink-faint",
  danger: "border border-negative-500/30 bg-white text-negative-700 hover:bg-negative-50 disabled:opacity-50",
  ghost: "text-ink-soft hover:bg-surface-sunken hover:text-ink disabled:opacity-50",
  ai: "bg-ai-500 text-white shadow-sm hover:bg-ai-500/90 disabled:opacity-50",
};
export const buttonSizes = { sm: "h-8 gap-1.5 px-3 text-[13px]", md: "h-10 gap-2 px-4 text-sm", lg: "h-11 gap-2 px-5 text-sm" };

export const buttonClass = (variant: keyof typeof buttonVariants = "primary", size: keyof typeof buttonSizes = "md", extra?: string) =>
  cn(
    "inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors",
    buttonSizes[size],
    buttonVariants[variant],
    extra,
  );
