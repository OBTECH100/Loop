import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, replace() {}, refresh() {} }) }));

import { renderToStaticMarkup } from "react-dom/server";
import * as Real from "@/components/analytics/charts";
import * as Lazy from "@/components/analytics/charts-lazy";

const points = [
  { date: "2026-11-01", count: 3 },
  { date: "2026-11-02", count: 5 },
];
const label = (html: string) => html.match(/aria-label="([^"]*)"/)?.[1];

describe("lazy chart placeholders", () => {
  const cases: Array<[string, () => JSX.Element, () => JSX.Element]> = [
    ["volume", () => <Lazy.VolumeChart points={points} />, () => <Real.VolumeChart points={points} />],
    ["sentiment", () => <Lazy.SentimentChart data={{ positive: 4, neutral: 2, negative: 6, unclassified: 1, total: 13 }} />, () => <Real.SentimentChart data={{ positive: 4, neutral: 2, negative: 6, unclassified: 1, total: 13 }} />],
    ["themes", () => <Lazy.ThemesChart themes={[{ id: "a", name: "Onboarding", count: 7, negative: 5 }]} />, () => <Real.ThemesChart themes={[{ id: "a", name: "Onboarding", count: 7, negative: 5 }]} />],
    ["sentiment over time", () => <Lazy.SentimentOverTimeChart points={[]} />, () => <Real.SentimentOverTimeChart points={[]} />],
    ["channels", () => <Lazy.ChannelChart channels={[{ channel: "SUPPORT_TICKET", count: 9, negative: 4 }]} />, () => <Real.ChannelChart channels={[{ channel: "SUPPORT_TICKET", count: 9, negative: 4 }]} />],
    ["theme trend", () => <Lazy.ThemeTrendChart points={points.map((p) => ({ ...p, negative: 1 }))} />, () => <Real.ThemeTrendChart points={points.map((p) => ({ ...p, negative: 1 }))} />],
  ];

  it.each(cases)("%s: the placeholder says exactly what the finished chart will say, and is marked busy", (_name, lazy, real) => {
    const placeholder = renderToStaticMarkup(lazy());
    expect(placeholder).toContain('aria-busy="true"');
    expect(label(placeholder)).toBeTruthy();
    expect(label(placeholder)).toBe(label(renderToStaticMarkup(real())));
  });

  it("the volume placeholder reserves the chart's height so the page does not jump", () => {
    expect(renderToStaticMarkup(<Lazy.VolumeChart points={points} />)).toContain("height:260px");
    expect(renderToStaticMarkup(<Lazy.VolumeChart points={points} height={180} />)).toContain("height:180px");
  });

  it("the charting library is not pulled in by merely importing the lazy wrapper", async () => {
    const src = await import("node:fs").then((fs) => fs.readFileSync("src/components/analytics/charts-lazy.tsx", "utf8"));
    expect(src).not.toMatch(/^import .* from "recharts"/m);
    expect(src).not.toMatch(/^import (?!type).* from "@\/components\/analytics\/charts";/m); // only a dynamic import() or a type import
  });
});
