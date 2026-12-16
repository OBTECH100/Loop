"use client";

import { useState } from "react";
import { Copy, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { apiFetch } from "@/lib/client-api";

interface Draft {
  reply: string;
  source: "ai" | "template";
  note: string | null;
  provider: { name: string; live: boolean };
}

/** Drafts a reply to the customer for the user to review, edit and send THEMSELVES. LOOP never sends anything. */
export function ReplyDrafter({ id }: { id: string }) {
  const [tone, setTone] = useState<"friendly" | "formal">("friendly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const d = await apiFetch<Draft>(`/api/feedback/${id}/reply`, { method: "POST", body: { tone } });
      setDraft(d);
      setText(d.reply);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not draft a reply.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("Copying was blocked by the browser. Select the text and copy it manually.");
    }
  }

  const origin = !draft
    ? ""
    : draft.source === "template"
      ? "Standard reply"
      : draft.provider.live
        ? `Drafted by ${draft.provider.name}`
        : "Demo AI draft (offline mock, not a real model)";

  return (
    <section aria-label="Reply to this customer" className="mt-6 rounded-lg border border-surface-line p-4">
      <h2 className="font-medium text-ink">Reply to this customer</h2>
      <p className="mt-1 text-sm text-ink-soft">LOOP drafts a reply for you to review, edit and send yourself. It never sends anything.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="reply-tone" className="sr-only">
          Tone
        </label>
        <select
          id="reply-tone"
          value={tone}
          onChange={(e) => setTone(e.target.value as "friendly" | "formal")}
          className={`${inputClass} w-36`}
        >
          <option value="friendly">Friendly</option>
          <option value="formal">Formal</option>
        </select>
        <Button size="sm" variant="secondary" onClick={run} disabled={busy}>
          <MessageSquareText size={14} aria-hidden="true" />
          {busy ? "Drafting…" : draft ? "Draft again" : "Draft a reply"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
          {error}
        </p>
      )}
      {draft && (
        <div className="mt-3">
          <label htmlFor="reply-text" className="sr-only">
            Draft reply (editable)
          </label>
          <textarea id="reply-text" value={text} onChange={(e) => setText(e.target.value)} rows={6} className={`${inputClass} h-auto`} />
          <p className="mt-1 text-xs text-ink-soft">{origin}. Check it before you use it.</p>
          {draft.note && <p className="mt-2 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700">{draft.note}</p>}
          <div className="mt-2 flex items-center gap-3">
            <Button size="sm" variant="secondary" onClick={copy}>
              <Copy size={14} aria-hidden="true" />
              Copy
            </Button>
            {copied && (
              <span role="status" className="text-sm text-positive-700">
                Copied
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
