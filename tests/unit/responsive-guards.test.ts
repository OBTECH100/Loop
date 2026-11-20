import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Static guards for the three mistakes that made pages overflow or misbehave on small screens. They read the
 * source, so they run everywhere (no browser needed) and fail with the exact file and class string.
 */
const files: string[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".tsx")) files.push(p);
  }
})("src");

const classStrings = (src: string) => [...src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].map((m) => m[1] ?? m[2] ?? "");
const has = (c: string, re: RegExp) => re.test(c);

describe("responsive guards", () => {
  it("every grid that changes columns at a breakpoint starts as one explicit column", () => {
    // Without `grid-cols-1`, a phone's implicit column grows to its widest unbreakable content and pushes the page sideways.
    const bad: string[] = [];
    for (const f of files)
      for (const c of classStrings(readFileSync(f, "utf8")))
        if (has(c, /(?<![\w:-])grid(?![\w-])/) && has(c, /\b(sm|md|lg|xl|2xl):grid-cols-/) && !has(c, /(?<![:\w-])grid-cols-/))
          bad.push(`${f}: ${c}`);
    expect(bad).toEqual([]);
  });

  it("scroll containers are positioned, so absolutely placed children (like sr-only text) are clipped with them", () => {
    const bad: string[] = [];
    for (const f of files)
      for (const c of classStrings(readFileSync(f, "utf8")))
        if (c.includes("overflow-x-auto") && !has(c, /(?<![\w:-])(relative|absolute|fixed|sticky)(?![\w-])/)) bad.push(`${f}: ${c}`);
    expect(bad).toEqual([]);
  });

  it("selects and inputs never combine the shared width class with a second width by string concatenation", () => {
    // `${selectClass} w-auto` keeps both w-full and w-auto and the wrong one wins. Use cn(), which merges them.
    const bad = files.filter((f) => /\$\{(selectClass|inputClass)\}/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });

  it("no SVG gradient is shared by id between copies that may be hidden (it renders nothing when the first copy is display:none)", () => {
    const logo = readFileSync("src/components/ui/wordmark.tsx", "utf8");
    expect(logo).not.toContain("url(#");
  });
});
