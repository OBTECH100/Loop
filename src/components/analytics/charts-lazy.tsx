"use client";

import { useEffect, useState, type ComponentProps, type ComponentType } from "react";
import { Skeleton } from "@/components/ui/card";
import type * as Charts from "@/components/analytics/charts";
import { channelLabel, sentimentLabel, sentimentOverTimeLabel, themeTrendLabel, themesLabel, volumeLabel } from "@/components/analytics/chart-labels";

/**
 * The charting library (Recharts) is about as large as the rest of a page put together. Loading it lazily means the page, its
 * numbers and its tables appear straight away and the charts fill in a moment later, instead of everything waiting on chart code.
 *
 * Until a chart has loaded, a placeholder of the SAME height (so nothing jumps) carries the SAME screen-reader summary, and that
 * summary is already in the server-rendered HTML. The real chart then replaces it.
 */
type ChartName = keyof typeof Charts;
type Props<K extends ChartName> = ComponentProps<(typeof Charts)[K]>;

function lazyChart<K extends ChartName>(name: K, label: (props: Props<K>) => string, height: (props: Props<K>) => number) {
  return function LazyChart(props: Props<K>) {
    const [Chart, setChart] = useState<ComponentType<Props<K>> | null>(null);
    useEffect(() => {
      let live = true;
      import("@/components/analytics/charts").then((m) => {
        if (live) setChart(() => m[name] as unknown as ComponentType<Props<K>>);
      });
      return () => {
        live = false;
      };
    }, []);
    // (The cast only sidesteps TypeScript's difficulty spreading generic props; callers are fully type-checked via Props<K>.)
    if (Chart) {
      const Loaded = Chart as unknown as ComponentType<Record<string, unknown>>;
      return <Loaded {...(props as Record<string, unknown>)} />;
    }
    return (
      <div role="img" aria-busy="true" aria-label={label(props)} style={{ height: height(props) }}>
        <Skeleton className="h-full w-full rounded-xl" />
      </div>
    );
  };
}

export const VolumeChart = lazyChart("VolumeChart", volumeLabel, (p) => p.height ?? 260);
export const SentimentChart = lazyChart("SentimentChart", sentimentLabel, () => 190);
export const ThemesChart = lazyChart("ThemesChart", themesLabel, (p) => Math.max(180, p.themes.length * 38 + 30));
export const SentimentOverTimeChart = lazyChart("SentimentOverTimeChart", sentimentOverTimeLabel, () => 260);
export const ChannelChart = lazyChart("ChannelChart", channelLabel, (p) => Math.max(180, p.channels.length * 44 + 30));
export const ThemeTrendChart = lazyChart("ThemeTrendChart", themeTrendLabel, () => 240);
