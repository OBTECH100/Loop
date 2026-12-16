import { describe, expect, it } from "vitest";
import Papa from "papaparse";
import { csvCell, toCsv } from "@/lib/csv-export";

describe("csvCell", () => {
  it("quotes every field and doubles embedded quotes", () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
  });
  it("neutralises spreadsheet formulas in text (CSV injection) but leaves ordinary text and numbers alone", () => {
    for (const evil of ['=HYPERLINK("http://evil.example","click")', "+1+1", "-2+3", "@SUM(A1:A9)", "\t=1+1", "\r=1+1"]) {
      expect(csvCell(evil), evil).toMatch(/^"'/);
    }
    expect(csvCell("Great app, 10/10")).toBe('"Great app, 10/10"');
    expect(csvCell("a=b")).toBe('"a=b"'); // only a LEADING trigger character matters
    expect(csvCell(-0.8)).toBe('"-0.8"'); // a real number is not text, so no apostrophe
    expect(csvCell(0)).toBe('"0"');
  });
  it("writes null/undefined as empty and strips NUL bytes", () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvCell("a\0b")).toBe('"ab"');
  });
  it("toCsv adds a UTF-8 BOM for Excel, CRLF line ends, and round-trips through a real parser", () => {
    const rows = [
      ["1", 'He said "hi", then\nleft', "Zoë 日本語", -0.5, null],
      ["2", "=1+1", "x", 0, "ok"],
    ];
    const csv = toCsv(["id", "content", "who", "score", "note"], rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    const parsed = Papa.parse<string[]>(csv.slice(1).trimEnd(), { skipEmptyLines: true }).data;
    expect(parsed[0]).toEqual(["id", "content", "who", "score", "note"]);
    expect(parsed[1]).toEqual(["1", 'He said "hi", then\nleft', "Zoë 日本語", "-0.5", ""]);
    expect(parsed[2][1]).toBe("'=1+1");
  });
});
