"use client";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { Info, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/client-api";
import { CHANNEL_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Channel, Sentiment } from "@prisma/client";

interface Source {
  n: number;
  id: string;
  content: string;
  channel: Channel;
  sentiment: Sentiment | null;
  customerLabel: string | null;
  submittedAt: string;
  similarity: number;
  cited: boolean;
}
interface Answer {
  answer: string;
  grounded: boolean;
  reason: string;
  sources: Source[];
  retrievedCount: number;
  provider: string;
  live: boolean;
}
type Msg = { role: "user"; text: string } | { role: "assistant"; result: Answer } | { role: "error"; text: string };

export const SUGGESTED = [
  "What are customers complaining about most?",
  "What do users think about onboarding?",
  "What problems do customers report with exports?",
  "What do customers say about pricing?",
  "What are customers requesting most frequently?",
  "What is causing negative feedback?",
];

/** Turns [n] markers into links that jump to the matching source card. */
function AnswerText({ text, msgIndex }: { text: string; msgIndex: number }) {
  return (
    <p className="whitespace-pre-wrap leading-relaxed text-ink">
      {text.split(/(\[\d+\])/g).map((part, i) => {
        const m = /^\[(\d+)\]$/.exec(part);
        return m ? (
          <a
            key={i}
            href={`#src-${msgIndex}-${m[1]}`}
            className="mx-0.5 rounded bg-ai-50 px-1 text-xs font-medium text-ai-700 hover:underline"
          >
            {m[1]}
          </a>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </p>
  );
}

function SourceCard({ s, msgIndex }: { s: Source; msgIndex: number }) {
  return (
    <li
      id={`src-${msgIndex}-${s.n}`}
      className={cn("rounded-lg border p-3 text-sm", s.cited ? "border-ai-700/30 bg-white" : "border-surface-line bg-surface")}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full font-medium",
            s.cited ? "bg-ai-700 text-white" : "bg-surface-line text-ink-soft",
          )}
        >
          {s.n}
        </span>
        <Badge>{CHANNEL_LABEL[s.channel]}</Badge>
        <SentimentBadge sentiment={s.sentiment} />
        <span className="text-ink-faint">
          {new Date(s.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          {s.customerLabel ? ` · ${s.customerLabel}` : ""}
        </span>
        <span className="ml-auto text-ink-faint">match {Math.round(s.similarity * 100)}%</span>
      </div>
      <p className="mt-2 text-ink">{s.content}</p>
      <Link href={`/inbox/${s.id}`} className="mt-1 inline-block text-xs font-medium text-brand-600 hover:underline">
        Open in inbox
      </Link>
    </li>
  );
}

export function AskChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function ask(question: string) {
    const q = question.trim();
    if (q.length < 3 || busy) return;
    setMessages((m) => [...m, { role: "user", text: q }]);
    setBusy(true);
    if (input.current) input.current.value = "";
    try {
      const result = await apiFetch<Answer>("/api/ai/ask", { method: "POST", body: { question: q } });
      setMessages((m) => [...m, { role: "assistant", result }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "error", text: e instanceof Error ? e.message : "Something went wrong." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {messages.length === 0 && (
        <div>
          <p className="mb-3 text-sm text-ink-soft">
            Ask a question about your customers. Answers use only your feedback and link to the records behind them.
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((q) => (
              <button
                key={q}
                onClick={() => ask(q)}
                className="rounded-full border border-surface-line bg-white px-3 py-1.5 text-sm text-ink-soft hover:border-ai-700/40 hover:text-ink"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-5" aria-live="polite">
        {messages.map((m, i) => {
          if (m.role === "user")
            return (
              <div key={i} className="ml-auto max-w-xl rounded-2xl rounded-br-sm bg-navy-900 px-4 py-2.5 text-sm text-white">
                {m.text}
              </div>
            );
          if (m.role === "error")
            return (
              <p key={i} role="alert" className="rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
                {m.text}
              </p>
            );
          const r = m.result;
          const cited = r.sources.filter((s) => s.cited),
            other = r.sources.filter((s) => !s.cited);
          return (
            <div key={i} className="max-w-3xl space-y-3">
              {r.grounded ? (
                <div className="rounded-2xl rounded-bl-sm border border-surface-line bg-white p-4">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ai-700">
                    <Sparkles size={13} aria-hidden="true" />
                    Answer from {r.retrievedCount} retrieved feedback items{!r.live && " · demo AI"}
                  </p>
                  <AnswerText text={r.answer} msgIndex={i} />
                  <p className="mt-3 text-xs text-ink-faint">
                    Based only on the items retrieved for this question, not on all feedback. Check the sources below.
                  </p>
                </div>
              ) : (
                <div className="flex gap-2 rounded-2xl rounded-bl-sm border border-surface-line bg-surface p-4 text-sm text-ink-soft">
                  <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>{r.answer}</p>
                </div>
              )}
              {cited.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-ink-soft">Sources cited</p>
                  <ul className="space-y-2">
                    {cited.map((s) => (
                      <SourceCard key={s.id} s={s} msgIndex={i} />
                    ))}
                  </ul>
                </div>
              )}
              {other.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-xs font-medium text-ink-soft">Also retrieved, not cited ({other.length})</summary>
                  <ul className="mt-2 space-y-2">
                    {other.map((s) => (
                      <SourceCard key={s.id} s={s} msgIndex={i} />
                    ))}
                  </ul>
                </details>
              )}
            </div>
          );
        })}
        {busy && (
          <p role="status" className="animate-pulse text-sm text-ink-soft">
            Searching your feedback…
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input.current?.value ?? "");
        }}
        className="sticky bottom-4 flex gap-2 rounded-xl border border-surface-line bg-white p-2 shadow-sm"
      >
        <label htmlFor="ask-input" className="sr-only">
          Your question
        </label>
        <input
          id="ask-input"
          ref={input}
          maxLength={500}
          placeholder="Ask about your customers…"
          autoComplete="off"
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:outline-none"
        />
        <Button type="submit" disabled={busy} className="bg-ai-700 hover:bg-ai-700/90">
          <Send size={15} aria-hidden="true" />
          Ask
        </Button>
      </form>
      {messages.length > 0 && (
        <p className="text-xs text-ink-faint">Each question is answered on its own; LOOP does not remember earlier questions.</p>
      )}
    </div>
  );
}
