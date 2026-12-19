"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { format } from "date-fns";
import { Check, Copy, History, Info, MessageSquarePlus, Send, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import { Badge, SentimentBadge } from "@/components/ui/badge";
import { AiOrb } from "@/components/ui/ai-orb";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { askLoop, type AskEvidence } from "@/services/ask-client";
import { CHANNEL_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  evidence?: AskEvidence[];
  followUps?: string[];
  matched?: number;
  keywords?: string[];
  rating?: "up" | "down";
  error?: boolean;
}
interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

const STORE = "loop.ask.v1";
const SUGGESTED = [
  "What are customers complaining about most?",
  "Why is negative feedback increasing?",
  "What are the most common payment issues?",
  "Which themes are growing this month?",
  "What should our team prioritize?",
];
const uid = () => Math.random().toString(36).slice(2, 10);

export function AskLoop({ canAsk, aiEnabled = false, initialQuestion }: { canAsk: boolean; aiEnabled?: boolean; initialQuestion?: string }) {
  const { toast } = useToast();
  const reduce = useReducedMotion();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState<{ id: string; shown: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Conversation history is kept in this browser only.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const parsed = JSON.parse(raw) as Conversation[];
        setConvs(parsed);
        setActiveId(parsed[0]?.id ?? null);
      }
    } catch {
      /* ignore corrupt or unavailable storage */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(convs.slice(0, 30)));
    } catch {
      /* ignore */
    }
  }, [convs]);
  useEffect(() => () => void (timer.current && clearInterval(timer.current)), []);

  const active = convs.find((c) => c.id === activeId) ?? null;
  useEffect(() => {
    // Follow the conversation as it grows. An empty chat stays at the top so the welcome content is fully visible.
    if (!active?.messages.length && !busy) {
      scroller.current?.scrollTo({ top: 0 });
      return;
    }
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [active?.messages.length, typing?.shown, busy, reduce]);

  const patch = useCallback(
    (cid: string, fn: (c: Conversation) => Conversation) => setConvs((l) => l.map((c) => (c.id === cid ? fn(c) : c))),
    [],
  );

  const send = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy || !canAsk) return;
      setInput("");
      setBusy(true);
      let cid = activeId;
      const userMsg: Message = { id: uid(), role: "user", text: q };
      if (!cid || !convs.some((c) => c.id === cid)) {
        cid = uid();
        const c: Conversation = { id: cid, title: q.slice(0, 48), updatedAt: Date.now(), messages: [userMsg] };
        setConvs((l) => [c, ...l]);
        setActiveId(cid);
      } else patch(cid, (c) => ({ ...c, updatedAt: Date.now(), messages: [...c.messages, userMsg] }));

      try {
        const r = await askLoop(q);
        const id = uid();
        const msg: Message = {
          id,
          role: "assistant",
          text: r.answer,
          evidence: r.evidence,
          followUps: r.followUps,
          matched: r.matched,
          keywords: r.keywords,
        };
        patch(cid, (c) => ({ ...c, messages: [...c.messages, msg] }));
        // Reveal the stored answer progressively. The text is already complete; this is presentation only.
        if (reduce) setTyping(null);
        else {
          setTyping({ id, shown: 0 });
          let shown = 0;
          timer.current = setInterval(() => {
            shown += 6;
            if (shown >= r.answer.length) {
              if (timer.current) clearInterval(timer.current);
              setTyping(null);
            } else setTyping({ id, shown });
          }, 16);
        }
      } catch (e) {
        patch(cid, (c) => ({
          ...c,
          messages: [
            ...c.messages,
            { id: uid(), role: "assistant", error: true, text: e instanceof Error ? e.message : "Something went wrong. Please try again." },
          ],
        }));
      } finally {
        setBusy(false);
      }
    },
    [activeId, busy, canAsk, convs, patch, reduce],
  );

  // A link from another page (for example "Ask LOOP about this theme") arrives with the question already written.
  const autoAsked = useRef(false);
  useEffect(() => {
    if (!initialQuestion || autoAsked.current || !canAsk) return;
    autoAsked.current = true;
    void send(initialQuestion);
  }, [initialQuestion, canAsk, send]);

  const copy = async (m: Message) => {
    try {
      await navigator.clipboard.writeText(m.text);
      setCopied(m.id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast({ tone: "error", title: "Could not copy", description: "Your browser blocked clipboard access." });
    }
  };

  const newChat = () => {
    setActiveId(null);
    setHistoryOpen(false);
  };
  const remove = (id: string) => {
    setConvs((l) => l.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
  };

  const history = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 py-3">
        <p className="text-sm font-semibold text-ink">History</p>
        <button
          onClick={newChat}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium text-ai-700 hover:bg-ai-50"
        >
          <MessageSquarePlus size={15} aria-hidden="true" /> New chat
        </button>
      </div>
      <ul className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {convs.length === 0 && (
          <li className="px-2 py-3 text-xs text-ink-soft">Your conversations appear here. They are stored in this browser only.</li>
        )}
        {convs.map((c) => (
          <li key={c.id} className="group relative">
            <button
              onClick={() => {
                setActiveId(c.id);
                setHistoryOpen(false);
              }}
              className={cn(
                "w-full rounded-lg px-2.5 py-2 text-left",
                c.id === activeId ? "bg-ai-50 text-ai-700" : "text-ink hover:bg-surface-sunken",
              )}
            >
              <span className="line-clamp-1 pr-6 text-sm font-medium">{c.title}</span>
              <span className="text-[11px] text-ink-faint">{format(c.updatedAt, "d MMM, HH:mm")}</span>
            </button>
            <button
              onClick={() => remove(c.id)}
              aria-label={`Delete conversation ${c.title}`}
              className="absolute right-1.5 top-2 rounded p-1 text-ink-faint opacity-0 hover:text-negative-700 focus:opacity-100 group-hover:opacity-100"
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[34rem] gap-4">
      <aside
        className="hidden w-64 shrink-0 overflow-hidden rounded-xl border border-surface-line bg-surface-card shadow-card lg:block"
        aria-label="Conversation history"
      >
        {history}
      </aside>

      <section
        className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-surface-line bg-surface-card shadow-card"
        aria-label="Ask LOOP conversation"
      >
        <div className="flex items-center gap-3 border-b border-surface-line px-4 py-3">
          <AiOrb size={32} thinking={busy} />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-ink">Ask LOOP</h2>
            <p className="text-xs text-ink-soft">Evidence-based answers from your customer feedback</p>
          </div>
          {aiEnabled ? <Badge className="bg-ai-50 text-ai-700">AI</Badge> : <Badge className="bg-neutral-50 text-neutral-700">Preview</Badge>}
          <button
            onClick={() => setHistoryOpen(true)}
            aria-label="Open conversation history"
            className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken lg:hidden"
          >
            <History size={18} />
          </button>
        </div>

        <div className="flex items-start gap-2 border-b border-neutral-500/20 bg-neutral-50 px-4 py-2 text-xs text-neutral-700" role="note">
          <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          {aiEnabled ? (
            <p>
              <strong>AI answers.</strong> An AI model writes each answer from your real feedback. It can make mistakes, so check the evidence
              cards, which are real records.
            </p>
          ) : (
            <p>
              <strong>Preview mode.</strong>{" "}
              <span className="sm:hidden">No AI model yet: answers are keyword summaries of your real feedback.</span>
              <span className="hidden sm:inline">
                No AI model is connected yet. Answers are plain summaries of keyword matches in your real feedback, and every evidence card is
                a real record. Generated answers arrive with the AI release.
              </span>
            </p>
          )}
        </div>

        <div ref={scroller} className="scroll-thin flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite">
          {!active || active.messages.length === 0 ? (
            <div className="m-auto flex w-full max-w-xl flex-col items-center py-2 text-center">
              <AiOrb size={64} className="mb-5" />
              <h3 className="text-lg font-semibold text-ink">What would you like to know?</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Ask about your customers. LOOP looks at the feedback in your workspace and shows the records behind every answer.
              </p>
              <div className="mt-6 flex w-full flex-col gap-2">
                {SUGGESTED.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    disabled={!canAsk || busy}
                    className="rounded-xl border border-surface-line bg-surface-card px-4 py-2.5 text-left text-sm text-ink transition-colors hover:border-ai-500/40 hover:bg-ai-50/50 disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {active.messages.map((m) => {
                const isTyping = typing?.id === m.id;
                const text = isTyping ? m.text.slice(0, typing!.shown) : m.text;
                const done = !isTyping;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={cn("flex", m.role === "user" && "justify-end")}
                  >
                    {m.role === "user" ? (
                      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-surface-card">{m.text}</p>
                    ) : (
                      <div className="max-w-full space-y-3 sm:max-w-[90%]">
                        <div
                          className={cn(
                            "rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed",
                            m.error ? "bg-negative-50 text-negative-700" : "bg-surface-sunken text-ink",
                          )}
                        >
                          {m.error && <span className="sr-only">Error: </span>}
                          {text}
                          {isTyping && (
                            <span className="ml-0.5 inline-block h-3.5 w-0.5 translate-y-0.5 animate-pulse bg-ai-700" aria-hidden="true" />
                          )}
                        </div>

                        {done && !m.error && m.evidence && (
                          <div>
                            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">
                              Evidence · {m.evidence.length} of {m.matched}
                              {m.matched && m.matched >= 40 ? "+" : ""} matching {m.matched === 1 ? "record" : "records"}
                            </p>
                            {m.evidence.length === 0 ? (
                              <p className="text-sm text-ink-soft">No supporting records were found, so there is nothing to show.</p>
                            ) : (
                              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {m.evidence.map((e) => (
                                  <li key={e.id} className="rounded-xl border border-surface-line bg-surface-card p-3 shadow-card">
                                    <p className="line-clamp-4 text-[13px] leading-snug text-ink">“{e.excerpt}”</p>
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                      <SentimentBadge sentiment={e.sentiment} />
                                      {e.themes.slice(0, 1).map((t) => (
                                        <Badge key={t} className="bg-brand-50 text-brand-700">
                                          {t}
                                        </Badge>
                                      ))}
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-[11px] text-ink-faint">
                                      <span>
                                        {CHANNEL_LABEL[e.channel]} · {format(new Date(e.submittedAt), "d MMM yyyy")}
                                      </span>
                                      <Link href={`/inbox/${e.id}`} className="font-medium text-brand-600 hover:underline">
                                        View original
                                      </Link>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        {done && !m.error && (
                          <div className="flex items-center gap-1 text-ink-faint">
                            <button
                              onClick={() => copy(m)}
                              aria-label="Copy response"
                              className="rounded-lg p-1.5 hover:bg-surface-sunken hover:text-ink"
                            >
                              {copied === m.id ? <Check size={15} className="text-positive-700" /> : <Copy size={15} />}
                            </button>
                            {(["up", "down"] as const).map((r) => (
                              <button
                                key={r}
                                onClick={() =>
                                  patch(active.id, (c) => ({
                                    ...c,
                                    messages: c.messages.map((x) => (x.id === m.id ? { ...x, rating: x.rating === r ? undefined : r } : x)),
                                  }))
                                }
                                aria-label={r === "up" ? "Helpful" : "Not helpful"}
                                aria-pressed={m.rating === r}
                                className={cn(
                                  "rounded-lg p-1.5 hover:bg-surface-sunken hover:text-ink",
                                  m.rating === r && "bg-surface-sunken text-ink",
                                )}
                              >
                                {r === "up" ? <ThumbsUp size={15} /> : <ThumbsDown size={15} />}
                              </button>
                            ))}
                          </div>
                        )}

                        {done && !m.error && m.followUps && m.id === active.messages[active.messages.length - 1]?.id && (
                          <div className="flex flex-wrap gap-2">
                            {m.followUps.map((f) => (
                              <button
                                key={f}
                                onClick={() => send(f)}
                                disabled={busy}
                                className="rounded-full border border-ai-500/30 bg-ai-50/60 px-3 py-1 text-xs font-medium text-ai-700 hover:bg-ai-50 disabled:opacity-50"
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
              {busy && (
                <motion.div
                  key="typing"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  role="status"
                  aria-label="LOOP is searching your feedback"
                  className="flex"
                >
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md bg-surface-sunken px-4 py-3.5">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="h-1.5 w-1.5 animate-blink rounded-full bg-ai-700"
                        style={{ animationDelay: `${i * 0.18}s` }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="border-t border-surface-line bg-surface-card p-3 sm:p-4"
        >
          <div className="flex items-end gap-2 rounded-xl border border-surface-line bg-surface-card p-1.5 shadow-sm focus-within:border-ai-500 focus-within:ring-2 focus-within:ring-ai-500/20">
            <label htmlFor="ask-input" className="sr-only">
              Ask a question about your customer feedback
            </label>
            <textarea
              id="ask-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              maxLength={500}
              disabled={!canAsk}
              placeholder={canAsk ? "Ask about your customers…" : "You do not have permission to ask questions."}
              className="max-h-32 min-h-[2.25rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm placeholder:text-ink-faint focus:outline-none"
            />
            <Button
              type="submit"
              variant="ai"
              size="sm"
              disabled={!input.trim() || !canAsk}
              loading={busy}
              aria-label="Send question"
              className="h-9 w-9 px-0"
            >
              {!busy && <Send size={15} aria-hidden="true" />}
            </Button>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-ink-faint">Enter to send, Shift+Enter for a new line.</p>
        </form>
      </section>

      <AnimatePresence>
        {historyOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Conversation history">
            <motion.button
              className="absolute inset-0 bg-navy-950/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHistoryOpen(false)}
              aria-label="Close history"
            />
            <motion.div
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.2 }}
              className="relative h-full w-72 max-w-[85vw] bg-surface-card shadow-pop"
            >
              <button
                onClick={() => setHistoryOpen(false)}
                aria-label="Close history"
                className="absolute right-2 top-2.5 rounded-lg p-1.5 text-ink-faint hover:bg-surface-sunken"
              >
                <X size={16} />
              </button>
              {history}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
