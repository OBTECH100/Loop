import Link from "next/link";
import { Info } from "lucide-react";
import { SentimentBar } from "@/components/analytics/sentiment-bar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CHANNEL_LABEL } from "@/lib/labels";
import { fmtDay } from "@/lib/reports/narrative";
import type { Quote, ReportContent } from "@/lib/reports/schema";
import type { Channel } from "@prisma/client";

const pct = (n: number | null) => (n === null ? "n/a" : `${n}%`);

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`sec-${n}`} className="print:break-inside-avoid">
      <h2 id={`sec-${n}`} className="mb-3 border-b border-surface-line pb-2 text-base font-semibold text-ink">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

function QuoteBlock({ q }: { q: Quote }) {
  return (
    <li className="border-l-2 border-brand-600 pl-4 print:break-inside-avoid">
      <blockquote className="italic text-ink">“{q.content}”</blockquote>
      <p className="mt-1 text-xs text-ink-faint">
        {CHANNEL_LABEL[q.channel as Channel] ?? q.channel} · {fmtDay(q.submittedAt)}
        {q.customerLabel ? ` · ${q.customerLabel}` : ""}
        {q.truncated && " · shortened"} ·{" "}
        <Link href={`/inbox/${q.feedbackId}`} className="font-medium text-brand-600 hover:underline print:hidden">
          open in inbox
        </Link>
      </p>
    </li>
  );
}

/** The full report, in the same ten sections and order as the PDF. Pure rendering of stored content. */
export function ReportView({ content: c }: { content: ReportContent }) {
  const s = c.stats,
    n = c.narrative;
  const maxCh = Math.max(1, ...s.channels.map((x) => x.count));
  const lastDay = new Date(new Date(c.period.end).getTime() - 1).toISOString();
  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        <span>
          {fmtDay(c.period.start)} to {fmtDay(lastDay)} ({c.period.days} days), compared with the previous {c.period.days} days.
        </span>
        {c.narrativeSource === "ai" ? (
          <Badge className="bg-ai-50 text-ai-700">Summary written by AI, checked against the figures</Badge>
        ) : (
          <Badge>Summary generated from the figures</Badge>
        )}
      </div>
      {c.narrativeNote && (
        <p className="flex items-start gap-2 rounded-lg bg-ai-50 px-3 py-2 text-sm text-ai-700">
          <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {c.narrativeNote}
        </p>
      )}

      <Section n={1} title="Executive summary">
        <p className="leading-relaxed text-ink">{n.executiveSummary}</p>
      </Section>

      <Section n={2} title="Feedback volume">
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            ["Total feedback", String(s.total)],
            ["Previous period", String(s.previousTotal)],
            ["Change", s.totalChangePct === null ? "n/a" : `${s.totalChangePct > 0 ? "+" : ""}${s.totalChangePct}%`],
            ["Classified", `${s.sentiment.classified} of ${s.total}`],
          ].map(([l, v]) => (
            <Card key={l} className="p-4">
              <p className="text-xs text-ink-soft">{l}</p>
              <p className="mt-1 text-2xl font-semibold text-ink">{v}</p>
            </Card>
          ))}
        </div>
        <ul className="mt-4 space-y-2">
          {s.channels.map((ch) => (
            <li key={ch.channel} className="flex items-center gap-3 text-sm">
              <span className="w-36 text-ink-soft">{CHANNEL_LABEL[ch.channel as Channel] ?? ch.channel}</span>
              <span className="h-2 flex-1 rounded-full bg-surface">
                <span className="block h-2 rounded-full bg-brand-600" style={{ width: `${(ch.count / maxCh) * 100}%` }} />
              </span>
              <span className="w-8 text-right font-medium text-ink">{ch.count}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section n={3} title="Major themes">
        {s.topThemes.length === 0 ? (
          <p className="text-sm text-ink-soft">No themes were found in this period.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-surface-line">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="bg-surface text-ink-soft">
                <tr>
                  <th className="px-4 py-2 font-medium">Theme</th>
                  <th className="px-4 py-2 font-medium">Mentions</th>
                  <th className="px-4 py-2 font-medium">Previous</th>
                  <th className="px-4 py-2 font-medium">Negative</th>
                  <th className="px-4 py-2 font-medium">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-line">
                {s.topThemes.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2 font-medium text-ink">{t.name}</td>
                    <td className="px-4 py-2">{t.count}</td>
                    <td className="px-4 py-2 text-ink-soft">{t.previousCount}</td>
                    <td className="px-4 py-2 text-negative-700">{t.negative}</td>
                    <td className="px-4 py-2">
                      {t.direction === "new" ? "New" : t.change === 0 ? "Flat" : `${t.change > 0 ? "+" : ""}${t.change}`}
                      {t.spike && <Badge className="ml-2 bg-negative-50 text-negative-700">Spike</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section n={4} title="Sentiment distribution">
        <SentimentBar positive={s.sentiment.positive} neutral={s.sentiment.neutral} negative={s.sentiment.negative} />
        <p className="mt-2 text-sm text-ink-soft">
          {pct(s.positivePct)} positive and {pct(s.negativePct)} negative, as a share of classified feedback.
          {s.sentiment.unclassified > 0 && ` ${s.sentiment.unclassified} items are not classified yet.`}
        </p>
      </Section>

      <Section n={5} title="Sentiment changes">
        <p className="leading-relaxed text-ink">{n.sentimentChanges}</p>
      </Section>
      <Section n={6} title="Important complaints">
        <p className="leading-relaxed text-ink">{n.complaints}</p>
      </Section>
      <Section n={7} title="Positive feedback">
        <p className="leading-relaxed text-ink">{n.positives}</p>
      </Section>

      <Section n={8} title="Representative customer quotations">
        <p className="mb-4 text-xs text-ink-faint">Copied word for word from your feedback and chosen by code, not written by AI.</p>
        {c.quotes.complaints.length === 0 && c.quotes.praise.length === 0 && (
          <p className="text-sm text-ink-soft">No classified feedback was available to quote in this period.</p>
        )}
        {c.quotes.complaints.length > 0 && (
          <>
            <h3 className="mb-2 text-sm font-medium text-negative-700">Complaints</h3>
            <ul className="mb-5 space-y-4">
              {c.quotes.complaints.map((q) => (
                <QuoteBlock key={q.feedbackId} q={q} />
              ))}
            </ul>
          </>
        )}
        {c.quotes.praise.length > 0 && (
          <>
            <h3 className="mb-2 text-sm font-medium text-positive-700">Praise</h3>
            <ul className="space-y-4">
              {c.quotes.praise.map((q) => (
                <QuoteBlock key={q.feedbackId} q={q} />
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section n={9} title="Emerging trends">
        <p className="leading-relaxed text-ink">{n.emergingTrends}</p>
      </Section>

      <Section n={10} title="Recommended actions">
        <ol className="space-y-3">
          {n.recommendedActions.map((a, i) => (
            <li key={i} className="flex gap-3 print:break-inside-avoid">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-medium text-white">
                {i + 1}
              </span>
              <div>
                <p className="font-medium text-ink">{a.title}</p>
                <p className="text-sm text-ink-soft">{a.rationale}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
