import type { Metadata } from "next";
<<<<<<< HEAD
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { AskChat } from "@/components/ai/ask-chat";
import { PageHeader } from "@/components/ui/card";
import { requirePageContext } from "@/lib/guards";
=======
import { AskLoop } from "@/components/ai/ask-loop";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { aiEnabled } from "@/lib/ai";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

export const metadata: Metadata = { title: "Ask LOOP" };
export const dynamic = "force-dynamic";

<<<<<<< HEAD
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
=======
export default async function AskLoopPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("ai:ask");
  const q = Array.isArray(searchParams.q) ? searchParams.q[0] : searchParams.q;
  return <AskLoop canAsk={can(ctx.role, "ai:ask")} aiEnabled={aiEnabled()} initialQuestion={q?.trim().slice(0, 300) || undefined} />;
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
}
