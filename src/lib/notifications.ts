// Plain module (no "use client") so server and client code can share the alert types.
export type AlertKind = "review" | "spike" | "sentiment" | "classify" | "admin";
export type AlertSeverity = "info" | "warning" | "critical";

export interface AppAlert {
  /** Changes when the situation changes, so a new spike or a bigger backlog counts as unread again. */
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  body: string;
  href: string;
}

export const ALERT_KINDS: { kind: AlertKind; label: string; description: string }[] = [
  { kind: "review", label: "Feedback to review", description: "New feedback that nobody has reviewed yet." },
  { kind: "spike", label: "Theme spikes", description: "Themes growing much faster than in the previous period." },
  { kind: "sentiment", label: "Sentiment shifts", description: "A noticeable rise in the share of negative feedback." },
  { kind: "classify", label: "AI classification", description: "Feedback that is still waiting for an AI sentiment and theme label." },
  { kind: "admin", label: "Admin tasks", description: "Things only admins can act on, such as password reset requests." },
];

export const ALERT_KIND_LABEL = Object.fromEntries(ALERT_KINDS.map((k) => [k.kind, k.label])) as Record<AlertKind, string>;
