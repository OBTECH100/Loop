import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * LOOP's look is deliberate (paper-grey page, ink, one highlighter-yellow accent, customer words in a serif, marker colours for
 * sentiment). These guards keep the generic "AI template" patterns from creeping back in, and catch classes that point at
 * colours which no longer exist (which fail silently: the element just loses its colour).
 */
const ROOT = join(__dirname, "..", "..", "src");
const files: string[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(name)) files.push(p);
  }
})(ROOT);
const read = (p: string) => readFileSync(p, "utf8");
const rel = (p: string) => relative(ROOT, p).replace(/\\/g, "/");

const offenders = (pattern: RegExp, except: (path: string) => boolean = () => false) =>
  files
    .filter((f) => !except(rel(f)))
    .flatMap((f) =>
      read(f)
        .split("\n")
        .map((line, i) => ({ f: rel(f), n: i + 1, line }))
        .filter(({ line }) => pattern.test(line)),
    )
    .map(({ f, n, line }) => `${f}:${n}: ${line.trim().slice(0, 100)}`);

describe("design guards", () => {
  it("no class refers to the removed navy colour (it would silently render nothing, e.g. a modal with no dimmed backdrop)", () => {
    expect(offenders(/\bnavy-\d/)).toEqual([]);
  });

  it("no gradient fills, frosted glass or glow blobs (the one loading shimmer in globals.css is exempt)", () => {
    expect(offenders(/bg-gradient-|backdrop-blur|\bblur-(2xl|3xl)\b|shadow-glow|conic-gradient/, (p) => p === "app/globals.css")).toEqual([]);
  });

  it("no decorative animation: nothing floats, drifts, pulses forever or fades in on scroll", () => {
    expect(offenders(/animate-(float|float-slow|drift|pulse-ring|spin-slow)|whileInView/)).toEqual([]);
  });

  it("no ALL-CAPS tracked-out labels (letter-spacing on a code or key is fine: it helps people read and copy it)", () => {
    expect(offenders(/\buppercase\b/)).toEqual([]);
    expect(offenders(/tracking-(wide|wider|widest|\[)/, () => false).filter((l) => !/<code|Your code is|temporaryPassword|font-mono/.test(l))).toEqual([]);
  });

  it("no sparkle icons standing in for 'AI'", () => {
    expect(offenders(/\bSparkles\b|\bWandSparkles\b/)).toEqual([]);
  });

  it("no hard-coded colours from the old blue and purple palette", () => {
    expect(offenders(/#(4B73F0|8B5CF6|315BEA|16A37A|E9A23B|E05252|3B5BDB|2563EB|6366F1)\b/i)).toEqual([]);
  });

  it("the type is Schibsted Grotesk and Source Serif 4, not a default (Inter, Geist, Space Grotesk, Roboto...)", () => {
    const layout = read(join(ROOT, "app", "layout.tsx"));
    expect(layout).toMatch(/SchibstedGrotesk/);
    expect(layout).toMatch(/SourceSerif4/);
    expect(layout).not.toMatch(/Geist|Inter\b|Space_Grotesk|Roboto|Poppins/);
  });

  it("customers' own words are set in the serif wherever they are quoted", () => {
    for (const p of ["components/inbox/inbox-list.tsx", "app/(dashboard)/dashboard/page.tsx", "components/reports/report-document.tsx", "app/(marketing)/page.tsx"])
      expect(read(join(ROOT, p)), p).toMatch(/font-serif/);
  });

  it("the cursor-glow and counting-number helpers are retired: nothing renders them", () => {
    expect(offenders(/<SpotlightGlow|<CountUp|<AnimatedValue/, (p) => p === "components/ui/motion.tsx" || p === "components/ui/spotlight.tsx")).toEqual([]);
  });
});
