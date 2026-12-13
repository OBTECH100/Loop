/**
 * Minimal, safe CSV writer for downloads.
 *  - Every field is quoted and embedded quotes are doubled, so commas, quotes and line breaks in customer text are safe.
 *  - Text beginning with = + - @ (or a tab / carriage return) is prefixed with an apostrophe. Spreadsheet programs would
 *    otherwise run it as a FORMULA ("CSV injection"), and customer feedback is untrusted text. Numbers are left alone.
 *  - A UTF-8 byte-order mark is added so Excel shows accented and non-Latin characters correctly.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let s = typeof value === "number" ? String(value) : value.replace(/\0/g, "");
  if (typeof value === "string" && FORMULA_START.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return `\uFEFF${[header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
