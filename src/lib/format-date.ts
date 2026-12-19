const utc = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

/** A fixed, timezone-independent date text ("29 Nov 2026, 14:03 UTC"), so the server and the browser always render the same. */
export const formatUtc = (d: Date | string) => `${utc.format(new Date(d))} UTC`;
