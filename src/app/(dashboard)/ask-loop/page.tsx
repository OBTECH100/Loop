import type { Metadata } from "next";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { AskChat } from "@/components/ai/ask-chat";
import { PageHeader } from "@/components/ui/card";
import { requirePageContext } from "@/lib/guards";

export const metadata: Metadata = { title: "Ask LOOP" };
export const dynamic = "force-dynamic";

export default async function AskLoopPage() {
  await requirePageContext("ai:ask");
  return (
    <>
      <PageHeader
        title="Ask LOOP"
        description="Questions answered from your own customer feedback, with the records behind every answer."
      />
      <AiModeNotice />
      <div className="max-w-4xl">
        <AskChat />
      </div>
    </>
  );
}
