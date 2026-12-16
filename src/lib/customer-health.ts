/**
 * Customer health: a plain, explainable rule (no AI). Looks at the LAST 30 DAYS of classified feedback:
 *  - at risk : 2+ negative items, and more negative than positive
 *  - watch   : at least one negative item (but not at risk)
 *  - happy   : at least one positive item and no negative ones
 *  - unknown : nothing classified in the window, or a generic label that is not one account (such as "iOS user")
 */
export type CustomerHealth = "at_risk" | "watch" | "happy" | "unknown";

export const RECENT_DAYS = 30;

/** Labels that describe a kind of user, not a single account, so health would be meaningless. */
const GENERIC = [/^(ios|android|ipad|iphone|mac|windows|web)( app)? user$/i, /^verified buyer$/i, /^anonymous/i, /^unknown/i];
export const isGenericLabel = (name: string) => GENERIC.some((re) => re.test(name.trim()));

export function customerHealth(c: { name: string; recentNegative: number; recentPositive: number }): {
  health: CustomerHealth;
  reason: string;
} {
  if (isGenericLabel(c.name)) return { health: "unknown", reason: "A generic label that covers many people, so no health is shown." };
  const { recentNegative: neg, recentPositive: pos } = c;
  if (neg >= 2 && neg > pos)
    return {
      health: "at_risk",
      reason: `${neg} negative ${neg === 1 ? "item" : "items"} in the last ${RECENT_DAYS} days${pos ? `, against ${pos} positive` : ""}.`,
    };
  if (neg >= 1) return { health: "watch", reason: `${neg} negative ${neg === 1 ? "item" : "items"} in the last ${RECENT_DAYS} days.` };
  if (pos >= 1)
    return {
      health: "happy",
      reason: `${pos} positive ${pos === 1 ? "item" : "items"} and nothing negative in the last ${RECENT_DAYS} days.`,
    };
  return { health: "unknown", reason: `No classified feedback in the last ${RECENT_DAYS} days.` };
}
