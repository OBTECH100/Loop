export interface HeatCell {
  date: string;
  total: number;
  /** 0 = nothing, 1..4 = quarter of the busiest day in the range. */
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Lays daily counts out as calendar columns (weeks, Monday first) of 7 rows. The first column is padded with
 * nulls so every date sits on its real weekday. Levels are relative to the busiest day shown, so the colours
 * always use the full scale.
 */
export function buildHeatmap(points: { date: string; total: number }[]) {
  const max = Math.max(0, ...points.map((p) => p.total));
  if (points.length === 0) return { weeks: [] as (HeatCell | null)[][], max };
  const DAY = 86_400_000;
  const ms = (d: string) => new Date(`${d}T00:00:00Z`).getTime();
  const sorted = [...points].sort((a, b) => ms(a.date) - ms(b.date));
  const first = ms(sorted[0]!.date);
  const firstMonday = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
  const weeks: (HeatCell | null)[][] = [];
  for (const p of sorted) {
    const idx = Math.round((ms(p.date) - firstMonday) / DAY); // days since the Monday of the first week
    const w = Math.floor(idx / 7);
    while (weeks.length <= w) weeks.push(Array.from({ length: 7 }, () => null));
    const level = p.total === 0 || max === 0 ? 0 : (Math.min(4, Math.max(1, Math.ceil((p.total / max) * 4))) as 1 | 2 | 3 | 4);
    weeks[w]![idx % 7] = { date: p.date, total: p.total, level };
  }
  return { weeks, max };
}
