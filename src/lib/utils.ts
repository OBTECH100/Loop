import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Browser-safe helpers only. Anything using node:crypto lives in server-utils.ts.
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || "workspace";
}
