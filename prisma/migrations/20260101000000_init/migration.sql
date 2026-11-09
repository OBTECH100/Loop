-- HAND-AUTHORED to match prisma/schema.prisma (Prisma's schema engine could not be
-- downloaded in the authoring sandbox). Verify on a machine with network access:
--   npx prisma migrate diff --from-migrations prisma/migrations \
--     --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$SHADOW_DATABASE_URL" --exit-code

CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'ANALYST', 'VIEWER');
CREATE TYPE "Channel" AS ENUM ('SUPPORT_TICKET', 'APP_STORE_REVIEW', 'NPS_SURVEY', 'SALES_CALL_NOTE', 'COMMUNITY_POST');
CREATE TYPE "Sentiment" AS ENUM ('POSITIVE', 'NEUTRAL', 'NEGATIVE');
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'REVIEWED', 'ACTIONED');
CREATE TYPE "ClassificationStatus" AS ENUM ('PENDING', 'CLASSIFIED', 'FAILED', 'NEEDS_REVIEW');

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "workspaceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "channel" "Channel" NOT NULL,
    "customerLabel" TEXT,
    "contentHash" TEXT NOT NULL,
    "sentiment" "Sentiment",
    "sentimentScore" DOUBLE PRECISION,
    "featureArea" TEXT,
    "explanation" TEXT,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "classificationStatus" "ClassificationStatus" NOT NULL DEFAULT 'PENDING',
    "classificationAttempts" INTEGER NOT NULL DEFAULT 0,
    "classificationError" TEXT,
    "classifiedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Theme" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Theme_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FeedbackTheme" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "feedbackId" TEXT NOT NULL,
    "themeId" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeedbackTheme_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Embedding" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "feedbackId" TEXT NOT NULL,
    "vector" vector(1536) NOT NULL,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Embedding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "createdById" TEXT,
    "title" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_slug_key" ON "Workspace"("slug");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_workspaceId_idx" ON "User"("workspaceId");
CREATE INDEX "User_workspaceId_role_idx" ON "User"("workspaceId", "role");

CREATE UNIQUE INDEX "Feedback_id_workspaceId_key" ON "Feedback"("id", "workspaceId");
CREATE UNIQUE INDEX "Feedback_workspaceId_contentHash_key" ON "Feedback"("workspaceId", "contentHash");
CREATE INDEX "Feedback_workspaceId_submittedAt_idx" ON "Feedback"("workspaceId", "submittedAt");
CREATE INDEX "Feedback_workspaceId_sentiment_idx" ON "Feedback"("workspaceId", "sentiment");
CREATE INDEX "Feedback_workspaceId_status_idx" ON "Feedback"("workspaceId", "status");
CREATE INDEX "Feedback_workspaceId_channel_idx" ON "Feedback"("workspaceId", "channel");
CREATE INDEX "Feedback_workspaceId_classificationStatus_idx" ON "Feedback"("workspaceId", "classificationStatus");
CREATE INDEX "Feedback_workspaceId_featureArea_idx" ON "Feedback"("workspaceId", "featureArea");

CREATE UNIQUE INDEX "Theme_id_workspaceId_key" ON "Theme"("id", "workspaceId");
CREATE UNIQUE INDEX "Theme_workspaceId_name_key" ON "Theme"("workspaceId", "name");
CREATE INDEX "Theme_workspaceId_idx" ON "Theme"("workspaceId");

CREATE UNIQUE INDEX "FeedbackTheme_feedbackId_themeId_key" ON "FeedbackTheme"("feedbackId", "themeId");
CREATE INDEX "FeedbackTheme_workspaceId_themeId_idx" ON "FeedbackTheme"("workspaceId", "themeId");
CREATE INDEX "FeedbackTheme_feedbackId_idx" ON "FeedbackTheme"("feedbackId");

CREATE UNIQUE INDEX "Embedding_feedbackId_key" ON "Embedding"("feedbackId");
CREATE UNIQUE INDEX "Embedding_feedbackId_workspaceId_key" ON "Embedding"("feedbackId", "workspaceId");
CREATE INDEX "Embedding_workspaceId_idx" ON "Embedding"("workspaceId");

CREATE INDEX "Report_workspaceId_createdAt_idx" ON "Report"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Theme" ADD CONSTRAINT "Theme_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeedbackTheme" ADD CONSTRAINT "FeedbackTheme_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeedbackTheme" ADD CONSTRAINT "FeedbackTheme_feedbackId_workspaceId_fkey" FOREIGN KEY ("feedbackId", "workspaceId") REFERENCES "Feedback"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeedbackTheme" ADD CONSTRAINT "FeedbackTheme_themeId_workspaceId_fkey" FOREIGN KEY ("themeId", "workspaceId") REFERENCES "Theme"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Embedding" ADD CONSTRAINT "Embedding_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Embedding" ADD CONSTRAINT "Embedding_feedbackId_workspaceId_fkey" FOREIGN KEY ("feedbackId", "workspaceId") REFERENCES "Feedback"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Report" ADD CONSTRAINT "Report_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
