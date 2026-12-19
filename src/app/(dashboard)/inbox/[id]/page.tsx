import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge, SentimentBadge, StatusBadge } from "@/components/ui/badge";
import { FeedbackActions } from "@/components/inbox/feedback-actions";
import { ApiError } from "@/lib/errors";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { CHANNEL_LABEL } from "@/lib/labels";
import { ReplyDrafter } from "@/components/ai/reply-drafter";
import { getFeedback } from "@/services/feedback.service";
import { similarTo } from "@/services/similar.service";
import { ReclassifyButton } from "@/components/ai/reclassify-button";

export const metadata: Metadata = { title: "Feedback" };
export const dynamic = "force-dynamic";

export default async function FeedbackDetailPage({ params }: { params: { id: string } }) {
  const ctx = await requirePageContext("feedback:read");
  const f = await getFeedback(ctx, params.id.slice(0, 64)).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const sim = await similarTo(ctx, f.id);
  const rows: [string, React.ReactNode][] = [
    ["Channel", CHANNEL_LABEL[f.channel]],
    ["Customer", f.customerLabel ?? "Not recorded"],
    ["Received", format(f.submittedAt, "d MMMM yyyy")],
    ["Added to LOOP", format(f.createdAt, "d MMM yyyy, HH:mm")],
    [
      "Classification",
      f.classificationStatus === "CLASSIFIED"
        ? "Classified"
        : f.classificationStatus === "PENDING"
          ? "Waiting in the queue"
          : f.classificationStatus === "FAILED"
            ? "Failed, will retry automatically"
            : "Needs review: automatic retries are exhausted",
    ],
    ["Feature area", f.featureArea ?? "Not classified yet"],
    [
      "Sentiment",
      <span key="s" className="flex items-center gap-2">
        <SentimentBadge sentiment={f.sentiment} />
        {f.sentimentScore !== null && <span className="text-ink-soft">score {f.sentimentScore.toFixed(2)}</span>}
      </span>,
    ],
    [
      "Themes",
      f.themes.length ? (
        <span key="t" className="flex flex-wrap gap-1.5">
          {f.themes.map((t) => (
            <Link key={t.theme.id} href={`/themes/${t.theme.id}`}>
              <Badge className="bg-brand-50 text-brand-700 hover:bg-brand-100">{t.theme.name}</Badge>
            </Link>
          ))}
        </span>
      ) : (
        "None assigned yet"
      ),
    ],
  ];
  return (
    <>
      <Link href="/inbox" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft size={15} aria-hidden="true" />
        Back to inbox
      </Link>
      <Card className="max-w-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Feedback</h1>
          {can(ctx.role, "feedback:write") ? (
            <FeedbackActions id={f.id} status={f.status} redirectOnDelete="/inbox" />
          ) : (
            <StatusBadge status={f.status} />
          )}
        </div>
<<<<<<< HEAD
        <blockquote className="mt-4 whitespace-pre-wrap border-l-2 border-brand-600 pl-4 text-ink">{f.content}</blockquote>
        {f.explanation && <p className="mt-4 rounded-lg bg-ai-50 px-3 py-2 text-sm text-ai-700">{f.explanation}</p>}
        {f.classificationError && (
          <p role="alert" className="mt-4 rounded-lg bg-negative-50 px-3 py-2 text-sm text-negative-700">
            Last classification error: {f.classificationError}
          </p>
        )}
        {can(ctx.role, "feedback:classify") && (
          <div className="mt-4">
            <ReclassifyButton id={f.id} label={f.classificationStatus === "CLASSIFIED" ? "Reclassify" : "Classify now"} />
          </div>
        )}
        {can(ctx.role, "feedback:write") && <ReplyDrafter id={f.id} />}
        <dl className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
=======
        <blockquote className="mt-4 whitespace-pre-wrap border-l-2 border-brand-600 pl-4 text-[15px] leading-relaxed text-ink">
          {f.content}
        </blockquote>
        {f.explanation && (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-ai-50 px-3 py-2 text-sm text-ai-700">
            <Sparkles size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            {f.explanation}
          </p>
        )}
        <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="mt-6 max-w-3xl">
        <h2 className="px-6 pt-5 font-medium text-ink">Similar feedback</h2>
        {!sim.indexed ? (
          <p className="px-6 py-4 text-sm text-ink-soft">
            This item has not been indexed for similarity yet.{" "}
            {can(ctx.role, "ai:run") ? "Open Settings and use “Generate missing embeddings”." : "An admin can index it from Settings."}
          </p>
        ) : sim.similar.length === 0 ? (
          <p className="px-6 py-4 text-sm text-ink-soft">Nothing else in your workspace is close to this.</p>
        ) : (
          <>
            {sim.veryClose > 0 && (
              <p className="px-6 pt-2 text-sm text-ink-soft">
                <strong className="text-ink">{sim.veryClose}</strong> other {sim.veryClose === 1 ? "item says" : "items say"} something very
                close to this.
              </p>
            )}
            <ul className="mt-2 divide-y divide-surface-line">
              {sim.similar.map((s) => (
                <li key={s.id} className="flex items-start gap-3 px-6 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/inbox/${s.id}`} className="text-ink hover:underline">
                      {s.content}
                    </Link>
                    <p className="mt-1 text-xs text-ink-soft">
                      {CHANNEL_LABEL[s.channel]} · {s.customerLabel ?? "No customer"} · {format(s.submittedAt, "d MMM yyyy")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <SentimentBadge sentiment={s.sentiment} />
                    <span className="text-xs tabular-nums text-ink-faint">{Math.round(s.similarity * 100)}% similar</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
