"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { apiFetch } from "@/lib/client-api";
import { classifyUntilDone, describeLoop } from "@/lib/classify-loop";

type Job = "classify" | "embeddings" | "cluster";

export function AiToolsPanel({ pending, unindexed, canRun }: { pending: number; unindexed: number | null; canRun: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Job | null>(null);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function run(job: Job) {
    setBusy(job);
    setMsg(null);
    try {
      if (job === "classify") {
        const final = await classifyUntilDone({
          remaining: pending,
          onProgress: (p) => setMsg({ tone: "success", text: describeLoop(p, false) }),
        });
        setMsg({ tone: final.rateLimited ? "error" : "success", text: describeLoop(final, true) });
      } else if (job === "embeddings") {
        let embedded = 0;
        let remaining = unindexed ?? 0;
        for (let round = 0; round < 8; round++) {
          const r = await apiFetch<{ embedded: number; remaining: number }>("/api/ai/embeddings", { method: "POST", body: { limit: 100 } });
          embedded += r.embedded;
          remaining = r.remaining;
          if (r.embedded === 0 || remaining === 0) break;
        }
        setMsg({ tone: "success", text: `Indexed ${embedded} items; ${remaining} still to index.` });
      } else {
        const r = await apiFetch<{ assigned: number; described: number; pruned: number; descriptionFailures: string[] }>(
          "/api/ai/cluster",
          { method: "POST" },
        );
        setMsg({
          tone: r.descriptionFailures.length ? "error" : "success",
          text: `Added ${r.assigned} items to themes, described ${r.described} themes, removed ${r.pruned} empty themes.${r.descriptionFailures.length ? ` Could not describe: ${r.descriptionFailures.join(", ")}.` : ""}`,
        });
      }
      router.refresh();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "That did not work." });
    } finally {
      setBusy(null);
    }
  }

  const rows: [Job, string, string][] = [
    ["classify", "Classify waiting feedback", `${pending} waiting. Works through them in small batches.`],
    [
      "embeddings",
      "Generate missing embeddings",
      unindexed === null ? "Needs a configured provider." : `${unindexed} items not yet searchable by Ask LOOP. Up to 100 per run.`,
    ],
    ["cluster", "Update themes", "Adds unthemed feedback to similar themes, writes descriptions, removes empty themes."],
  ];
  return (
    <div className="space-y-3">
      <FormAlert message={msg?.text ?? null} tone={msg?.tone} />
      <ul className="divide-y divide-surface-line rounded-xl border border-surface-line">
        {rows.map(([job, label, hint]) => (
          <li key={job} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">{label}</p>
              <p className="text-xs text-ink-soft">{hint}</p>
            </div>
            {canRun && (
              <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => run(job)}>
                {busy === job ? "Running…" : "Run"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!canRun && <p className="text-xs text-ink-faint">Only admins and analysts can run these.</p>}
    </div>
  );
}
