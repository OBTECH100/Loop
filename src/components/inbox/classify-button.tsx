"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/client-api";

interface Result {
  classified: number;
  failed: number;
  remaining: number;
}

/** Labels unclassified feedback with AI, a batch at a time, so Themes, Analytics and Ask LOOP have real data to work with. */
export function ClassifyButton({ pending }: { pending: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  async function run() {
    setBusy(true);
    setDone(0);
    let total = 0;
    let failed = 0;
    let left = pending;
    try {
      for (let round = 0; round < 8 && left > 0; round++) {
        const r = await apiFetch<Result>("/api/feedback/classify", { method: "POST", body: {} });
        total += r.classified;
        failed += r.failed;
        left = r.remaining;
        setDone(total);
        if (r.classified === 0) break;
      }
      toast({
        tone: total > 0 ? "success" : "error",
        title: total > 0 ? `${total} ${total === 1 ? "item" : "items"} classified` : "Nothing could be classified",
        description: left > 0 ? `${left} still waiting. Run it again to continue.` : failed > 0 ? `${failed} could not be labelled.` : undefined,
      });
    } catch (e) {
      toast({ tone: "error", title: "Could not classify", description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <Button variant="ai" onClick={run} disabled={busy}>
      <Sparkles size={15} aria-hidden="true" />
      {busy ? `Classifying… ${done} done` : `Classify ${pending.toLocaleString()} with AI`}
    </Button>
  );
}
