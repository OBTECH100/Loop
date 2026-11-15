import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { CHANNEL_LABEL } from "@/lib/labels";
import { fmtDay } from "@/lib/reports/narrative";
import type { ReportContent } from "@/lib/reports/schema";
import type { Channel } from "@prisma/client";

const A4 = { w: 595.28, h: 841.89 };
const M = 48; // page margin
const C = {
  ink: rgb(0.06, 0.11, 0.2),
  soft: rgb(0.29, 0.35, 0.45),
  faint: rgb(0.46, 0.51, 0.61),
  line: rgb(0.89, 0.9, 0.93),
  brand: rgb(0.14, 0.34, 0.9),
  pos: rgb(0.18, 0.56, 0.36),
  neu: rgb(0.85, 0.59, 0.17),
  neg: rgb(0.79, 0.25, 0.25),
  grey: rgb(0.72, 0.75, 0.81),
  ai: rgb(0.36, 0.18, 0.72),
};

/**
 * The built-in PDF fonts only cover Latin-1 text. Anything else (emoji, CJK, Arabic...) would make pdf-lib throw,
 * so unsupported characters are replaced with "?" and the export always succeeds. The on-screen report is unaffected.
 */
export function sanitizeForPdf(text: string, supported: Set<number>): string {
  let out = "";
  for (const ch of text.replace(/\t/g, "    ").replace(/\r/g, "")) {
    const cp = ch.codePointAt(0)!;
    out += ch === "\n" || supported.has(cp) ? ch : "?";
  }
  return out;
}

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    public doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
    public italic: PDFFont,
    private supported: Set<number>,
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.y = A4.h - M;
  }
  ensure(h: number) {
    if (this.y - h < M + 14) this.newPage();
  }
  private clean(t: string) {
    return sanitizeForPdf(t, this.supported);
  }
  wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const para of this.clean(text).split("\n")) {
      let line = "";
      for (let word of para.split(" ")) {
        while (font.widthOfTextAtSize(word, size) > maxWidth) {
          // break a very long word (e.g. a URL) so it can never overflow the page
          let cut = word.length;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut--;
          if (line) {
            lines.push(line);
            line = "";
          }
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
        else {
          lines.push(line);
          line = word;
        }
      }
      lines.push(line);
    }
    return lines;
  }
  text(
    t: string,
    o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; indent?: number; gap?: number; width?: number } = {},
  ) {
    const size = o.size ?? 10;
    const font = o.font ?? this.font;
    const indent = o.indent ?? 0;
    const lead = size * 1.4;
    for (const line of this.wrap(t, font, size, (o.width ?? A4.w - 2 * M) - indent)) {
      this.ensure(lead);
      this.page.drawText(line, { x: M + indent, y: this.y - size, size, font, color: o.color ?? C.ink });
      this.y -= lead;
    }
    this.y -= o.gap ?? 4;
  }
  heading(t: string) {
    this.ensure(40);
    this.y -= 8;
    this.page.drawText(this.clean(t), { x: M, y: this.y - 13, size: 13, font: this.bold, color: C.ink });
    this.y -= 18;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.6, color: C.line });
    this.y -= 8;
  }
  rect(x: number, y: number, w: number, h: number, color: ReturnType<typeof rgb>) {
    if (w > 0) this.page.drawRectangle({ x, y, width: w, height: h, color });
  }
  /** A comparison bar: label on the left, bar, then the figure. */
  bar(label: string, value: number, max: number, color: ReturnType<typeof rgb>, right: string) {
    this.ensure(18);
    const lw = 120,
      bw = 250;
    this.page.drawText(this.clean(label), { x: M, y: this.y - 10, size: 9.5, font: this.font, color: C.soft });
    this.rect(M + lw, this.y - 11, bw, 9, C.line);
    this.rect(M + lw, this.y - 11, max > 0 ? (value / max) * bw : 0, 9, color);
    this.page.drawText(this.clean(right), { x: M + lw + bw + 8, y: this.y - 10, size: 9.5, font: this.font, color: C.ink });
    this.y -= 18;
  }
  row(cells: { t: string; x: number; bold?: boolean; color?: ReturnType<typeof rgb> }[], size = 9.5) {
    this.ensure(16);
    for (const c of cells)
      this.page.drawText(this.clean(c.t), {
        x: M + c.x,
        y: this.y - size,
        size,
        font: c.bold ? this.bold : this.font,
        color: c.color ?? C.ink,
      });
    this.y -= 16;
  }
  quote(q: { content: string; channel: string; customerLabel: string | null; submittedAt: string }) {
    const size = 9.5,
      width = A4.w - 2 * M - 14;
    const body = this.wrap(`"${q.content}"`, this.italic, size, width);
    const meta = `${CHANNEL_LABEL[q.channel as Channel] ?? q.channel} · ${fmtDay(q.submittedAt)}${q.customerLabel ? ` · ${q.customerLabel}` : ""}`;
    this.ensure(body.length * size * 1.4 + 22);
    const top = this.y;
    for (const line of body) {
      this.page.drawText(line, { x: M + 12, y: this.y - size, size, font: this.italic, color: C.ink });
      this.y -= size * 1.4;
    }
    this.page.drawText(this.clean(meta), { x: M + 12, y: this.y - 8, size: 8, font: this.font, color: C.faint });
    this.y -= 14;
    this.rect(M, this.y, 2.5, top - this.y - 2, C.brand);
    this.y -= 6;
  }
}

const pct = (n: number | null) => (n === null ? "n/a" : `${n}%`);

/** Renders a saved report to a PDF. Pure function of the stored content, so an export always matches the screen. */
export async function renderReportPdf(report: { title: string; createdBy: string | null; content: ReportContent }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const [font, bold, italic] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.HelveticaOblique),
  ]);
  doc.setTitle(sanitizeForPdf(report.title, new Set(font.getCharacterSet())));
  doc.setProducer("LOOP");
  doc.setCreator("LOOP");
  const w = new Writer(doc, font, bold, italic, new Set(font.getCharacterSet()));
  const c = report.content;
  const s = c.stats;
  const n = c.narrative;
  const lastDay = new Date(new Date(c.period.end).getTime() - 1).toISOString();

  w.text("LOOP  ·  Voice of Customer", { size: 9, font: bold, color: C.brand, gap: 6 });
  w.text(report.title, { size: 21, font: bold, gap: 6 });
  w.text(
    `${fmtDay(c.period.start)} to ${fmtDay(lastDay)} (${c.period.days} days) · generated ${fmtDay(c.generatedAt)}${report.createdBy ? ` by ${report.createdBy}` : ""}`,
    { size: 9.5, color: C.soft, gap: 2 },
  );
  if (c.narrativeNote) w.text(c.narrativeNote, { size: 9, font: italic, color: C.ai, gap: 6 });

  w.heading("1. Executive summary");
  w.text(n.executiveSummary, { size: 10.5 });

  w.heading("2. Feedback volume");
  const change =
    s.totalChangePct === null
      ? "no previous period to compare"
      : `${s.totalChangePct >= 0 ? "+" : ""}${s.totalChangePct}% vs previous ${c.period.days} days (${s.previousTotal})`;
  w.row(
    [
      { t: `${s.total}`, x: 0, bold: true },
      { t: `feedback items  ·  ${change}`, x: 36 },
    ],
    11,
  );
  w.y -= 4;
  const maxCh = Math.max(1, ...s.channels.map((x) => x.count));
  for (const ch of s.channels) w.bar(CHANNEL_LABEL[ch.channel as Channel] ?? ch.channel, ch.count, maxCh, C.brand, String(ch.count));

  w.heading("3. Major themes");
  if (s.topThemes.length === 0) w.text("No themes were found in this period.", { color: C.soft });
  else {
    w.row(
      [
        { t: "Theme", x: 0, bold: true, color: C.soft },
        { t: "Mentions", x: 230, bold: true, color: C.soft },
        { t: "Previous", x: 290, bold: true, color: C.soft },
        { t: "Negative", x: 350, bold: true, color: C.soft },
        { t: "Trend", x: 410, bold: true, color: C.soft },
      ],
      9,
    );
    for (const t of s.topThemes) {
      const trend = t.direction === "new" ? "New" : t.change === 0 ? "Flat" : `${t.change > 0 ? "+" : ""}${t.change}`;
      w.row([
        { t: t.name, x: 0 },
        { t: String(t.count), x: 230 },
        { t: String(t.previousCount), x: 290 },
        { t: String(t.negative), x: 350, color: t.negative ? C.neg : C.ink },
        { t: `${trend}${t.spike ? " (spike)" : ""}`, x: 410, color: t.spike ? C.neg : C.ink },
      ]);
    }
  }

  w.heading("4. Sentiment distribution");
  const sd = s.sentiment,
    maxS = Math.max(1, sd.positive, sd.neutral, sd.negative, sd.unclassified);
  w.bar("Positive", sd.positive, maxS, C.pos, `${sd.positive} (${pct(s.positivePct)} of classified)`);
  w.bar("Neutral", sd.neutral, maxS, C.neu, String(sd.neutral));
  w.bar("Negative", sd.negative, maxS, C.neg, `${sd.negative} (${pct(s.negativePct)} of classified)`);
  w.bar("Not yet classified", sd.unclassified, maxS, C.grey, String(sd.unclassified));

  w.heading("5. Sentiment changes");
  w.text(n.sentimentChanges, { size: 10.5 });

  w.heading("6. Important complaints");
  w.text(n.complaints, { size: 10.5 });

  w.heading("7. Positive feedback");
  w.text(n.positives, { size: 10.5 });

  w.heading("8. Representative customer quotations");
  w.text("Quotations are copied word for word from your feedback. They are selected by code, not written by AI.", {
    size: 8.5,
    font: italic,
    color: C.faint,
  });
  if (c.quotes.complaints.length) {
    w.text("Complaints", { font: bold, color: C.neg, gap: 3 });
    c.quotes.complaints.forEach((q) => w.quote(q));
  }
  if (c.quotes.praise.length) {
    w.text("Praise", { font: bold, color: C.pos, gap: 3 });
    c.quotes.praise.forEach((q) => w.quote(q));
  }
  if (!c.quotes.complaints.length && !c.quotes.praise.length)
    w.text("No classified feedback was available to quote in this period.", { color: C.soft });

  w.heading("9. Emerging trends");
  w.text(n.emergingTrends, { size: 10.5 });

  w.heading("10. Recommended actions");
  n.recommendedActions.forEach((a, i) => {
    w.text(`${i + 1}. ${a.title}`, { font: bold, gap: 1 });
    w.text(a.rationale, { color: C.soft, indent: 14, gap: 6 });
  });

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`LOOP · ${sanitizeForPdf(report.title, new Set(font.getCharacterSet())).slice(0, 70)}`, {
      x: M,
      y: 24,
      size: 8,
      font,
      color: C.faint,
    });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: A4.w - M - font.widthOfTextAtSize(label, 8), y: 24, size: 8, font, color: C.faint });
  });
  return doc.save();
}
