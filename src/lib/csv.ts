import Papa from "papaparse";
import { Channel } from "@prisma/client";

export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 5000;
export const REQUIRED_HEADERS = ["content", "channel"] as const;

const CHANNEL_ALIASES: Record<string, Channel> = {
  support: "SUPPORT_TICKET",
  ticket: "SUPPORT_TICKET",
  support_ticket: "SUPPORT_TICKET",
  zendesk: "SUPPORT_TICKET",
  app_store: "APP_STORE_REVIEW",
  app_store_review: "APP_STORE_REVIEW",
  review: "APP_STORE_REVIEW",
  play_store: "APP_STORE_REVIEW",
  nps: "NPS_SURVEY",
  survey: "NPS_SURVEY",
  nps_survey: "NPS_SURVEY",
  sales: "SALES_CALL_NOTE",
  sales_call: "SALES_CALL_NOTE",
  sales_call_note: "SALES_CALL_NOTE",
  community: "COMMUNITY_POST",
  forum: "COMMUNITY_POST",
  community_post: "COMMUNITY_POST",
};

export function normalizeChannel(raw: string): Channel | null {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const exact = key.toUpperCase();
  if ((Object.values(Channel) as string[]).includes(exact)) return exact as Channel;
  return CHANNEL_ALIASES[key] ?? null;
}

export interface ParsedRow {
  row: number;
  content: string;
  channel: Channel;
  customerLabel?: string;
  submittedAt: Date;
}
export interface RowError {
  row: number;
  message: string;
}
export interface ParsedCsv {
  rows: ParsedRow[];
  errors: RowError[];
  totalRows: number;
}

export class CsvFileError extends Error {}

/** Parses and validates CSV text. `row` numbers match the spreadsheet (header = row 1, first data row = 2). */
export function parseFeedbackCsv(text: string, now = new Date()): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_"),
  });
  const headers = result.meta.fields ?? [];
  const missing = REQUIRED_HEADERS.filter((h) => !headers.includes(h));
  if (missing.length)
    throw new CsvFileError(
      `Missing required column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}. Expected: content, channel, customer_label, created_at.`,
    );
  if (result.data.length === 0) throw new CsvFileError("The file has a header but no data rows.");
  if (result.data.length > MAX_CSV_ROWS)
    throw new CsvFileError(`The file has ${result.data.length} rows; the limit is ${MAX_CSV_ROWS}. Split it into smaller files.`);

  const errors: RowError[] = [];
  const structural = new Set<number>();
  for (const e of result.errors) {
    if (e.row === undefined) continue;
    structural.add(e.row);
    errors.push({
      row: e.row + 2,
      message: e.type === "FieldMismatch" ? "Wrong number of columns (check for unquoted commas)." : e.message,
    });
  }

  const rows: ParsedRow[] = [];
  result.data.forEach((raw, i) => {
    if (structural.has(i)) return;
    const row = i + 2;
    const problems: string[] = [];
    const content = (raw.content ?? "").trim();
    if (content.length < 5) problems.push("content must be at least 5 characters");
    if (content.length > 5000) problems.push("content is longer than 5000 characters");
    const channel = normalizeChannel(raw.channel ?? "");
    if (!channel) problems.push(`unknown channel "${(raw.channel ?? "").trim()}"`);
    let submittedAt = now;
    const rawDate = (raw.created_at ?? "").trim();
    if (rawDate) {
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) problems.push(`created_at "${rawDate}" is not a valid date`);
      else if (d.getTime() > now.getTime() + 86_400_000) problems.push("created_at is in the future");
      else submittedAt = d;
    }
    const customerLabel = (raw.customer_label ?? "").trim().slice(0, 120) || undefined;
    if (problems.length || !channel) errors.push({ row, message: problems.join("; ") });
    else rows.push({ row, content, channel, customerLabel, submittedAt });
  });
  errors.sort((a, b) => a.row - b.row);
  return { rows, errors, totalRows: result.data.length };
}
