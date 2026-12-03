import { apiFetch } from "@/lib/client-api";
import type { AskPreview, Evidence } from "@/services/ask.service";

// Type-only imports: nothing from the server module is bundled into the browser.
export type AskEvidence = Evidence;
export type AskResponse = AskPreview;

/**
 * Single seam for the assistant. It calls /api/ask: keyword retrieval over real feedback, with an AI-written
 * answer when the server has an AI provider configured (otherwise the plain preview answer).
 */
export function askLoop(question: string): Promise<AskResponse> {
  return apiFetch<AskResponse>("/api/ask", { method: "POST", body: { question } });
}
