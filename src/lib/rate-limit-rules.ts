import type { Rule } from "@/lib/rate-limit";

const MIN = 60;
const HOUR = 3600;

/**
 * Login limits count FAILED attempts only. Three keys are used so that one attacker cannot lock a real user out:
 *  - email + IP: tight, so guessing one account from one place stops quickly (and a victim on another IP is unaffected)
 *  - IP alone: stops one address trying many accounts
 *  - email alone: a loose backstop for attackers who rotate IPs
 */
export const LOGIN_EMAIL_IP: Rule = { name: "login-email-ip", limit: 5, windowSeconds: 15 * MIN };
export const LOGIN_IP: Rule = { name: "login-ip", limit: 30, windowSeconds: 15 * MIN };
export const LOGIN_EMAIL: Rule = { name: "login-email", limit: 50, windowSeconds: HOUR };

export const REGISTER_IP: Rule = { name: "register-ip", limit: 5, windowSeconds: HOUR };

/** Per signed-in user. These protect AI spend and the database. */
export const ASK: Rule = { name: "ask", limit: 20, windowSeconds: 10 * MIN };
export const CLASSIFY_BATCH: Rule = { name: "classify-batch", limit: 120, windowSeconds: HOUR }; // batches are small on free tiers, so a full queue takes many calls
export const CLUSTER: Rule = { name: "cluster", limit: 10, windowSeconds: HOUR };
export const EMBEDDINGS: Rule = { name: "embeddings", limit: 30, windowSeconds: HOUR };
export const RECLASSIFY: Rule = { name: "reclassify", limit: 60, windowSeconds: HOUR };
export const REPORT_CREATE: Rule = { name: "report-create", limit: 10, windowSeconds: HOUR };
/** Drafting a customer reply (one AI call each). */
export const REPLY_DRAFT: Rule = { name: "reply-draft", limit: 30, windowSeconds: HOUR };
export const EXPORT: Rule = { name: "export", limit: 20, windowSeconds: HOUR };
/** Classifying a manually added item inline. Over the limit the item is still saved, just left in the queue. */
export const INLINE_CLASSIFY: Rule = { name: "inline-classify", limit: 100, windowSeconds: HOUR };
