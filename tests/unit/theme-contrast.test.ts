import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Colour is defined once, as CSS variables for the light and dark themes. These tests read those definitions and fail
 * if any text/background pair people actually see drops below WCAG AA (4.5:1 for text), in EITHER theme.
 */
const css = readFileSync("src/app/globals.css", "utf8");
type RGB = [number, number, number];

function theme(selector: string): Record<string, RGB> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} block`).toBeGreaterThan(-1);
  const body = css.slice(start, css.indexOf("}", start));
  const out: Record<string, RGB> = {};
  for (const m of body.matchAll(/--c-([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+);/g)) out[m[1]!] = [+m[2]!, +m[3]!, +m[4]!];
  return out;
}
const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const WHITE: RGB = [255, 255, 255];

const THEMES = { light: theme(":root"), dark: theme(".dark") } as const;

describe.each(Object.entries(THEMES))("%s theme colours meet AA contrast", (_name, t) => {
  const surfaces = ["card", "surface", "sunken", "brand-50"];

  it("primary, secondary and faint text are readable on every surface", () => {
    for (const s of surfaces)
      for (const text of ["ink", "ink-soft", "ink-faint"]) expect(ratio(t[text]!, t[s]!), `${text} on ${s}`).toBeGreaterThanOrEqual(4.5);
  });

  it("white text on the solid button colours is readable", () => {
    for (const solid of ["brand-solid", "brand-solid-hover", "ai-solid", "negative-solid", "positive-solid"])
      expect(ratio(WHITE, t[solid]!), solid).toBeGreaterThanOrEqual(4.5);
  });

  it("status badges (coloured text on its own tint) are readable", () => {
    for (const k of ["positive", "neutral", "negative", "ai", "brand"])
      expect(ratio(t[`${k}-700`]!, t[`${k}-50`]!), `${k}-700 on ${k}-50`).toBeGreaterThanOrEqual(4.5);
  });

  it("the faint grey keeps its place in the hierarchy: ink, then soft, then faint", () => {
    const card = t.card!;
    expect(ratio(t.ink!, card)).toBeGreaterThan(ratio(t["ink-soft"]!, card));
    expect(ratio(t["ink-soft"]!, card)).toBeGreaterThan(ratio(t["ink-faint"]!, card));
  });
});

describe("the optional green accent for the auth screens", () => {
  it("has a solid green that holds white text", () => {
    const layout = readFileSync("src/app/(auth)/layout.tsx", "utf8");
    const m = layout.match(/"--c-brand-solid":\s*"(\d+) (\d+) (\d+)"/);
    expect(m).not.toBeNull();
    expect(ratio(WHITE, [+m![1]!, +m![2]!, +m![3]!])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("source guards for theme-safe colour", () => {
  const files: string[] = [];
  (function walk(dir: string) {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx|ts)$/.test(p)) files.push(p);
    }
  })("src");
  const classes = (src: string) => [...src.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");

  it("no component hard-codes a white background (it stays white in dark mode and hides light text)", () => {
    const bad = files.filter((f) => /(?<![\w-])bg-white(?![\w/-])/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });

  it("white text only sits on the solid colours, which are dark enough in both themes", () => {
    const bad: string[] = [];
    for (const f of files)
      for (const c of classes(readFileSync(f, "utf8")))
        if (/(?<![\w-])text-white(?![\w/-])/.test(c) && /(?<![\w-])bg-(brand|ai|negative|positive|neutral)-(500|600|700)(?![\w/-])/.test(c))
          bad.push(`${f}: ${c}`);
    expect(bad).toEqual([]);
  });
});
