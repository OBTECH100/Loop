import { describe, expect, it } from "vitest";
import { CsvFileError, normalizeChannel, parseFeedbackCsv } from "@/lib/csv";
import { classifyTrend, resolvePeriod } from "@/lib/analytics-period";
import { analyticsQuerySchema } from "@/lib/validations/analytics";

const NOW = new Date("2026-03-15T10:00:00Z");

describe("normalizeChannel", () => {
  it.each([
    ["SUPPORT_TICKET", "SUPPORT_TICKET"],
    ["support ticket", "SUPPORT_TICKET"],
    ["App Store", "APP_STORE_REVIEW"],
    ["nps", "NPS_SURVEY"],
    ["Sales-Call", "SALES_CALL_NOTE"],
    ["forum", "COMMUNITY_POST"],
  ])("%s → %s", (raw, expected) => expect(normalizeChannel(raw)).toBe(expected));
  it("returns null for unknown channels", () => expect(normalizeChannel("fax")).toBeNull());
});

describe("parseFeedbackCsv", () => {
  it("parses quoted commas, a BOM, flexible headers and reports spreadsheet row numbers", () => {
    const csv =
      '\uFEFFContent, Channel ,Customer Label,Created_At\n"Checkout fails, again",support,Acme,2026-03-01\nTiny,nps,x,2026-03-02\nLong enough text,fax,y,2026-03-03\nGood text here,nps,,not-a-date\nFuture text here,nps,,2999-01-01\n';
    const r = parseFeedbackCsv(csv, NOW);
    expect(r.totalRows).toBe(5);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ row: 2, content: "Checkout fails, again", channel: "SUPPORT_TICKET", customerLabel: "Acme" });
    expect(r.errors.map((e) => e.row)).toEqual([3, 4, 5, 6]);
    expect(r.errors[1].message).toContain('unknown channel "fax"');
    expect(r.errors[2].message).toContain("not a valid date");
    expect(r.errors[3].message).toContain("future");
  });
  it("defaults created_at to now when blank", () => {
    expect(parseFeedbackCsv("content,channel\nA decent comment,nps\n", NOW).rows[0].submittedAt).toEqual(NOW);
  });
  it("flags rows with the wrong number of columns instead of silently dropping them", () => {
    const r = parseFeedbackCsv("content,channel,customer_label\nGood comment here,nps,Acme\nBad, unquoted, comma,nps,Acme\n", NOW);
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].row).toBe(3);
  });
  it("rejects files with missing required columns or no data", () => {
    expect(() => parseFeedbackCsv("text,source\nhello,nps\n")).toThrow(CsvFileError);
    expect(() => parseFeedbackCsv("content,channel\n")).toThrow(/no data rows/);
  });
});

describe("resolvePeriod", () => {
  it("30d ends tomorrow 00:00 UTC (includes today) and the previous period is adjacent and equal length", () => {
    const p = resolvePeriod({ range: "30d" }, NOW);
    expect(p.end.toISOString()).toBe("2026-03-16T00:00:00.000Z");
    expect(p.start.toISOString()).toBe("2026-02-14T00:00:00.000Z");
    expect(p.prevEnd).toEqual(p.start);
    expect(p.prevEnd.getTime() - p.prevStart.getTime()).toBe(p.end.getTime() - p.start.getTime());
    expect(p.days).toBe(30);
  });
  it("custom range includes the whole end day", () => {
    const q = analyticsQuerySchema.parse({ from: "2026-03-01", to: "2026-03-03" });
    const p = resolvePeriod(q, NOW);
    expect(p.days).toBe(3);
    expect(p.end.toISOString()).toBe("2026-03-04T00:00:00.000Z");
  });
});

describe("analyticsQuerySchema", () => {
  it("rejects half-specified, inverted and oversized ranges", () => {
    expect(analyticsQuerySchema.safeParse({ from: "2026-03-01" }).success).toBe(false);
    expect(analyticsQuerySchema.safeParse({ from: "2026-03-05", to: "2026-03-01" }).success).toBe(false);
    expect(analyticsQuerySchema.safeParse({ from: "2024-01-01", to: "2026-01-01" }).success).toBe(false);
    expect(analyticsQuerySchema.safeParse({ range: "1y" }).success).toBe(false);
  });
});

describe("classifyTrend", () => {
  it.each([
    [5, 0, "new", true],
    [2, 0, "new", false],
    [6, 3, "up", true],
    [5, 3, "up", false],
    [2, 4, "down", false],
    [3, 3, "flat", false],
    [0, 0, "flat", false],
  ] as const)("count %i vs previous %i → %s, spike %s", (c, p, dir, spike) =>
    expect(classifyTrend(c, p)).toEqual({ direction: dir, spike }),
  );
});
