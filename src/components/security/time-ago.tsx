"use client";

import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { formatUtc } from "@/lib/format-date";

/** "5 minutes ago". The first render is a fixed UTC date (identical on server and browser), then it turns relative. */
export function TimeAgo({ iso }: { iso: string }) {
  const [text, setText] = useState(() => formatUtc(iso));
  useEffect(() => {
    const update = () => setText(formatDistanceToNow(new Date(iso), { addSuffix: true }));
    update();
    const t = setInterval(update, 60_000);
    return () => clearInterval(t);
  }, [iso]);
  return (
    <time dateTime={iso} title={formatUtc(iso)}>
      {text}
    </time>
  );
}
