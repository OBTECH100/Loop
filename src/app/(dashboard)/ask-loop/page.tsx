import type { Metadata } from "next";
import { AskLoop } from "@/components/ai/ask-loop";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { aiEnabled } from "@/lib/ai";

export const metadata: Metadata = { title: "Ask LOOP" };
export const dynamic = "force-dynamic";

export default async function AskLoopPage() {
  const ctx = await requirePageContext("ai:ask");
  return <AskLoop canAsk={can(ctx.role, "ai:ask")} aiEnabled={aiEnabled()} />;
}
