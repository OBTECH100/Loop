import { Info, Sparkles } from "lucide-react";
import { getAIStatus } from "@/lib/ai";

/** Always tells the reader which AI is behind the screen, so demo output is never mistaken for a real model. */
export function AiModeNotice() {
  const s = getAIStatus();
  if (!s.configured) {
    return (
      <p role="alert" className="mb-5 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
        AI is not configured: {s.error} Feedback is still saved and will be classified once a provider is set up.
      </p>
    );
  }
  if (s.provider === "mock") {
    return (
      <p className="mb-5 flex items-start gap-2 rounded-lg bg-ai-50 px-3 py-2 text-sm text-ai-700">
        <Sparkles size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          <strong>Demo AI.</strong> LOOP is running on its offline mock provider (keyword rules, not a real AI model), so sentiment, themes
          and answers are illustrative. An admin can connect a live provider in the environment settings.
        </span>
      </p>
    );
  }
  if (s.dataNotice) {
    return (
      <p className="mb-5 flex items-start gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
        <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{s.dataNotice}</span>
      </p>
    );
  }
  return null;
}
