import { format } from "date-fns";
import { CHANNEL_LABEL } from "@/lib/labels";
import { SENTIMENT_COLORS } from "@/lib/chart-colors";
import type { Channel } from "@prisma/client";
import type { ReportContent } from "@/services/report.service";

const day = (iso: string) => format(new Date(`${iso}T00:00:00Z`), "d MMM yyyy");

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid border-t border-surface-line pt-6">
      <h2 className="mb-3 flex items-baseline gap-3 text-lg font-semibold text-ink">
        <span className="text-sm font-medium text-brand-600">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const Quotes = ({ items, empty }: { items: ReportContent["quotes"]; empty: string }) =>
  items.length === 0 ? (
    <p className="text-sm text-ink-soft">{empty}</p>
  ) : (
    <ul className="space-y-3">
      {items.map((q) => (
        <li key={q.id} className="border-l-2 border-brand-600 pl-4">
          <p className="text-sm leading-relaxed text-ink">
            “{q.content.length > 280 ? `${q.content.slice(0, 277).trimEnd()}…` : q.content}”
          </p>
          <p className="mt-1 text-xs text-ink-faint">
            {CHANNEL_LABEL[q.channel as Channel]} · {format(new Date(q.submittedAt), "d MMM yyyy")}
            {q.customerLabel ? ` · ${q.customerLabel}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );

/** Document-style report. Rendered identically for the live preview, the saved report page and print/PDF. */
export function ReportDocument({
  title,
  content,
  createdAt,
  author,
}: {
  title: string;
  content: ReportContent;
  createdAt?: string;
  author?: string | null;
}) {
  const s = content.sentiment;
  const classified = s.positive + s.neutral + s.negative;
  const bar = (n: number) => (classified ? (n / classified) * 100 : 0);
  const maxTheme = Math.max(1, ...content.themes.map((t) => t.count));
  return (
    <article
      className="report-sheet space-y-8 rounded-xl border border-surface-line bg-surface-card p-6 shadow-card sm:p-10"
      aria-label={title}
    >
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Voice of Customer report</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">
          {day(content.period.from)} – {day(content.period.to)} · {content.period.days} {content.period.days === 1 ? "day" : "days"}
          {createdAt && ` · Created ${format(new Date(createdAt), "d MMM yyyy")}`}
          {author && ` by ${author}`}
        </p>
      </header>

      <Section n={1} title="Executive summary">
        <p className="text-[15px] leading-relaxed text-ink">{content.executiveSummary}</p>
        <p className="mt-2 text-xs text-ink-faint">Written by rules from the figures below. No AI model was used for this report.</p>
      </Section>

      <Section n={2} title="Feedback overview">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-soft">Total feedback</dt>
            <dd className="text-2xl font-semibold text-ink">{content.overview.total.toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">Previous period</dt>
            <dd className="text-2xl font-semibold text-ink">{content.overview.previousTotal.toLocaleString()}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">Change</dt>
            <dd className="text-2xl font-semibold text-ink">
              {content.overview.changePct === null ? "—" : `${content.overview.changePct > 0 ? "+" : ""}${content.overview.changePct}%`}
            </dd>
          </div>
        </dl>
        {content.overview.channels.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
            {content.overview.channels.map((c) => (
              <li key={c.channel}>
                {c.channel}: <span className="font-medium text-ink">{c.count}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section n={3} title="Sentiment analysis">
        {classified === 0 ? (
          <p className="text-sm text-ink-soft">None of this period’s feedback has been classified, so sentiment is not available.</p>
        ) : (
          <>
            <div
              className="flex h-3 overflow-hidden rounded-full bg-surface-sunken"
              role="img"
              aria-label={`${s.positive} positive, ${s.neutral} neutral, ${s.negative} negative`}
            >
              <span style={{ width: `${bar(s.positive)}%`, background: SENTIMENT_COLORS.positive }} />
              <span style={{ width: `${bar(s.neutral)}%`, background: SENTIMENT_COLORS.neutral }} />
              <span style={{ width: `${bar(s.negative)}%`, background: SENTIMENT_COLORS.negative }} />
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              {s.positive} positive ({s.positivePct}%) · {s.neutral} neutral · {s.negative} negative ({s.negativePct}%)
              {s.unclassified > 0 && ` · ${s.unclassified} not classified`}
            </p>
          </>
        )}
      </Section>

      <Section n={4} title="Key customer themes">
        {content.themes.length === 0 ? (
          <p className="text-sm text-ink-soft">No themed feedback in this period.</p>
        ) : (
          <ul className="space-y-2.5">
            {content.themes.map((t) => (
              <li key={t.id}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-ink">{t.name}</span>
                  <span className="text-ink-soft">
                    {t.count} mentions · {t.negative} negative
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-sunken">
                  <div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${(t.count / maxTheme) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section n={5} title="Important complaints">
        <Quotes items={content.complaints} empty="No negative feedback in this period." />
      </Section>
      <Section n={6} title="Positive customer feedback">
        <Quotes items={content.positives} empty="No positive feedback in this period." />
      </Section>

      <Section n={7} title="Emerging trends">
        {content.trends.length === 0 ? (
          <p className="text-sm text-ink-soft">No theme grew against the previous period.</p>
        ) : (
          <ul className="space-y-1.5 text-sm text-ink">
            {content.trends.map((t) => (
              <li key={t.id}>
                <span className="font-medium">{t.name}</span>{" "}
                <span className="text-ink-soft">{t.direction === "new" ? "is new this period" : `is up ${t.change}`}</span>
                {t.spike && (
                  <span className="ml-2 rounded-full bg-negative-50 px-2 py-0.5 text-xs font-medium text-negative-700">Spike</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section n={8} title="Customer quotes">
        <Quotes items={content.quotes} empty="No quotes to show for this period." />
      </Section>

      <Section n={9} title="Recommended actions">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink">
          {content.actions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ol>
      </Section>
    </article>
  );
}
