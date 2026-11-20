import { describe, expect, it } from "vitest";
import { negativeShareColor, packBubbles } from "@/lib/bubble-pack";
import { buildHeatmap } from "@/lib/heatmap";

const box = { width: 640, height: 340 };

describe("packBubbles (theme map)", () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, value: (i * 7) % 23 }));

  it("never overlaps and keeps every circle inside the canvas", () => {
    const b = packBubbles(items, box);
    expect(b).toHaveLength(items.length);
    for (let i = 0; i < b.length; i++) {
      expect(b[i]!.x - b[i]!.r).toBeGreaterThanOrEqual(-0.01);
      expect(b[i]!.x + b[i]!.r).toBeLessThanOrEqual(box.width + 0.01);
      expect(b[i]!.y - b[i]!.r).toBeGreaterThanOrEqual(-0.01);
      expect(b[i]!.y + b[i]!.r).toBeLessThanOrEqual(box.height + 0.01);
      for (let j = i + 1; j < b.length; j++)
        expect(Math.hypot(b[i]!.x - b[j]!.x, b[i]!.y - b[j]!.y)).toBeGreaterThanOrEqual(b[i]!.r + b[j]!.r - 0.01);
    }
  });
  it("sizes by value, is deterministic, and handles empty and single inputs", () => {
    const a = packBubbles(items, box);
    expect(packBubbles(items, box)).toEqual(a);
    const big = a.find((x) => x.value === 22)!;
    const small = a.find((x) => x.value === 1)!;
    expect(big.r).toBeGreaterThan(small.r);
    expect(packBubbles([], box)).toEqual([]);
    const one = packBubbles([{ id: "x", value: 0 }], box);
    expect(one).toHaveLength(1);
    expect(one[0]!.x).toBeCloseTo(box.width / 2);
  });
  it("colours healthy green, mid amber and negative red", () => {
    expect(negativeShareColor(0)).toBe("rgb(22 163 122)");
    expect(negativeShareColor(0.5)).toBe("rgb(233 162 59)");
    expect(negativeShareColor(1)).toBe("rgb(224 82 82)");
    expect(negativeShareColor(5)).toBe(negativeShareColor(1));
  });
});

describe("buildHeatmap (activity calendar)", () => {
  const day = (d: string, total: number) => ({ date: d, total });
  it("puts each date on its real weekday, Monday first, padding the first week", () => {
    // 2026-11-11 is a Wednesday
    const { weeks } = buildHeatmap([day("2026-11-11", 1), day("2026-11-12", 2), day("2026-11-15", 3), day("2026-11-16", 4)]);
    expect(weeks).toHaveLength(2);
    expect(weeks[0]!.map((c) => c?.date ?? null)).toEqual([null, null, "2026-11-11", "2026-11-12", null, null, "2026-11-15"].map((x) => x));
    expect(buildHeatmap([day("2026-11-09", 1), day("2026-11-25", 1)]).weeks).toHaveLength(3); // a gap of whole weeks keeps its empty columns
    expect(weeks[1]![0]!.date).toBe("2026-11-16"); // Monday starts a new column
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
  it("scales levels to the busiest day and gives zero days level 0", () => {
    const { weeks, max } = buildHeatmap([day("2026-11-09", 0), day("2026-11-10", 1), day("2026-11-11", 5), day("2026-11-12", 10)]);
    const cells = weeks.flat().filter(Boolean);
    expect(max).toBe(10);
    expect(cells.map((c) => c!.level)).toEqual([0, 1, 2, 4]); // 5 of a max of 10 is exactly half, so level 2
  });
  it("copes with no data", () => {
    expect(buildHeatmap([])).toEqual({ weeks: [], max: 0 });
    expect(buildHeatmap([day("2026-11-09", 0)]).weeks[0]![0]!.level).toBe(0);
  });
});

describe("packBubbles aspect", () => {
  const items = Array.from({ length: 11 }, (_, i) => ({ id: `t${i}`, value: 1 + ((i * 5) % 7) }));
  it("a taller aspect still never overlaps and stays inside a phone-sized canvas", () => {
    const b = packBubbles(items, { width: 360, height: 340, minR: 20, maxR: 54, aspect: 0.8 });
    for (let i = 0; i < b.length; i++) {
      expect(b[i]!.x - b[i]!.r).toBeGreaterThanOrEqual(-0.01);
      expect(b[i]!.x + b[i]!.r).toBeLessThanOrEqual(360.01);
      expect(b[i]!.y - b[i]!.r).toBeGreaterThanOrEqual(-0.01);
      expect(b[i]!.y + b[i]!.r).toBeLessThanOrEqual(340.01);
      for (let j = i + 1; j < b.length; j++)
        expect(Math.hypot(b[i]!.x - b[j]!.x, b[i]!.y - b[j]!.y)).toBeGreaterThanOrEqual(b[i]!.r + b[j]!.r - 0.01);
    }
  });
});
