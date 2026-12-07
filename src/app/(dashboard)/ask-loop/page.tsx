import type { Metadata } from "next";
import { AskLoop } from "@/components/ai/ask-loop";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { aiEnabled } from "@/lib/ai";

export const metadata: Metadata = { title: "Ask LOOP" };
export const dynamic = "force-dynamic";

export default async function AskLoopPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const ctx = await requirePageContext("ai:ask");
  const q = Array.isArray(searchParams.q) ? searchParams.q[0] : searchParams.q;
  return <AskLoop canAsk={can(ctx.role, "ai:ask")} aiEnabled={aiEnabled()} initialQuestion={q?.trim().slice(0, 300) || undefined} />;
}
