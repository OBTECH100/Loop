import type { Channel, FeedbackStatus, Role, Sentiment } from "@prisma/client";

export const CHANNEL_LABEL: Record<Channel, string> = {
  SUPPORT_TICKET: "Support ticket",
  APP_STORE_REVIEW: "App store review",
  NPS_SURVEY: "NPS survey",
  SALES_CALL_NOTE: "Sales call note",
  COMMUNITY_POST: "Community post",
};
export const STATUS_LABEL: Record<FeedbackStatus, string> = { NEW: "New", REVIEWED: "Reviewed", ACTIONED: "Actioned" };
export const SENTIMENT_LABEL: Record<Sentiment, string> = { POSITIVE: "Positive", NEUTRAL: "Neutral", NEGATIVE: "Negative" };
export const ROLE_LABEL: Record<Role, string> = { ADMIN: "Admin", ANALYST: "Analyst", VIEWER: "Viewer" };
export const CHANNELS = Object.keys(CHANNEL_LABEL) as Channel[];
export const STATUSES = Object.keys(STATUS_LABEL) as FeedbackStatus[];
export const ROLES = Object.keys(ROLE_LABEL) as Role[];
