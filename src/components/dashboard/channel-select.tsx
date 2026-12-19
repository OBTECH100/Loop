"use client";

import { useTransition } from "react";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { selectClass } from "@/components/ui/field";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/labels";

/** Applies instantly on change; keeps the current date range in the URL. */
export function ChannelSelect({ channel, range, from, to }: { channel?: string; range: string; from?: string; to?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Channel"
      value={channel ?? ""}
      disabled={pending}
      onChange={(e) => {
        const sp = new URLSearchParams();
        if (from && to) {
          sp.set("from", from);
          sp.set("to", to);
        } else sp.set("range", range);
        if (e.target.value) sp.set("channel", e.target.value);
        start(() => router.push(`${pathname}?${sp}`));
      }}
      className={cn(selectClass, "w-auto")}
    >
      <option value="">All channels</option>
      {CHANNELS.map((c) => (
        <option key={c} value={c}>
          {CHANNEL_LABEL[c]}
        </option>
      ))}
    </select>
  );
}
