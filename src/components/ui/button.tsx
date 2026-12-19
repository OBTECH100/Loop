"use client";

import { forwardRef } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonSizes, buttonVariants } from "@/components/ui/button-styles";

type Props = Omit<HTMLMotionProps<"button">, "children"> & {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
  loading?: boolean;
  children?: React.ReactNode;
};

<<<<<<< HEAD
export function buttonClass(variant: keyof typeof variants = "primary", size: "sm" | "md" = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
    size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm",
    variants[variant],
    className,
  );
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: Props) {
=======
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "md", loading, className, type = "button", disabled, children, ...props },
  ref,
) {
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={disabled || loading ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.1 }}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed",
        buttonSizes[size],
        buttonVariants[variant],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
      {children}
    </motion.button>
  );
});
