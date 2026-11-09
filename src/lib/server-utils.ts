import { createHash, randomBytes } from "node:crypto";
import { slugify } from "@/lib/utils";

// Server-only helpers (node:crypto). Never import this file from a client component.

export const uniqueSlug = (name: string) => `${slugify(name)}-${randomBytes(3).toString("hex")}`;

/** Dedupe key: same text, channel, customer and calendar day in one workspace = same feedback. */
export function feedbackHash(content: string, channel: string, customerLabel: string | undefined, submittedAt: Date): string {
  const normalised = content.toLowerCase().replace(/\s+/g, " ").trim();
  const day = submittedAt.toISOString().slice(0, 10);
  return createHash("sha256")
    .update([normalised, channel, (customerLabel ?? "").toLowerCase().trim(), day].join("\u0000"))
    .digest("hex");
}
