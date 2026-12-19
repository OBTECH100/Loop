export interface BubbleInput {
  id: string;
  value: number;
}
export interface Bubble extends BubbleInput {
  x: number;
  y: number;
  r: number;
}

/**
 * Deterministic circle packing for the theme map. Bigger values get bigger circles (radius grows with the
 * square root of the value, so AREA is proportional to mentions). Circles are placed along an outward spiral at
 * the first spot where they do not touch an earlier one, then the whole layout is scaled to fit the canvas.
 * Uniform scaling keeps every gap intact, so circles never overlap.
 */
export function packBubbles(
  items: BubbleInput[],
  {
    width,
    height,
    padding = 6,
    minR = 16,
    maxR = 64,
    margin = 8,
    aspect = 1.3,
  }: { width: number; height: number; padding?: number; minR?: number; maxR?: number; margin?: number; aspect?: number },
): Bubble[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  const maxV = Math.max(1, sorted[0]!.value);
  const radius = (v: number) => minR + (maxR - minR) * Math.sqrt(Math.max(0, v) / maxV);

  const placed: Bubble[] = [];
  for (const it of sorted) {
    const r = radius(it.value);
    let spot: { x: number; y: number } | null = null;
    for (let t = 0; t < 4000 && !spot; t++) {
      const ang = t * 0.42;
      const dist = 1.8 * t * 0.35;
      const x = dist * Math.cos(ang) * aspect; // >1 spreads the cluster sideways for wide canvases, <1 packs it taller for phones
      const y = dist * Math.sin(ang);
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + r + padding)) spot = { x, y };
    }
    placed.push({ ...it, ...(spot ?? { x: 0, y: 0 }), r });
  }

  const minX = Math.min(...placed.map((p) => p.x - p.r));
  const maxX = Math.max(...placed.map((p) => p.x + p.r));
  const minY = Math.min(...placed.map((p) => p.y - p.r));
  const maxY = Math.max(...placed.map((p) => p.y + p.r));
  const scale = Math.min((width - 2 * margin) / (maxX - minX), (height - 2 * margin) / (maxY - minY), 1.3);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return placed.map((p) => ({
    id: p.id,
    value: p.value,
    x: width / 2 + (p.x - cx) * scale,
    y: height / 2 + (p.y - cy) * scale,
    r: p.r * scale,
  }));
}

/** Healthy (green) to mostly negative (red) through amber, from a 0..1 negative share. */
export function negativeShareColor(share: number): string {
  const stops: [number, number, number][] = [
    [22, 163, 122],
    [233, 162, 59],
    [224, 82, 82],
  ];
  const s = Math.min(1, Math.max(0, share)) * 2;
  const i = Math.min(1, Math.floor(s));
  const f = s - i;
  const [a, b] = [stops[i]!, stops[i + 1]!];
  return `rgb(${[0, 1, 2].map((k) => Math.round(a[k]! + (b[k]! - a[k]!) * f)).join(" ")})`;
}
