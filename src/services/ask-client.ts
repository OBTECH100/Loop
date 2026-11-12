import { apiFetch } from "@/lib/client-api";
import type { AskPreview, Evidence } from "@/services/ask.service";

// Type-only imports: nothing from the server module is bundled into the browser.
export type AskEvidence = Evidence;
export type AskResponse = AskPreview;

/**
 * Single seam for the assistant. Today it calls the preview endpoint (keyword retrieval over real
 * feedback, no AI model). When the AI release ships, only the endpoint behind this call changes.
 */
export function askLoop(question: string): Promise<AskResponse> {
  return apiFetch<AskResponse>("/api/ask/preview", { method: "POST", body: { question } });
}
