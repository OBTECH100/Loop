-- CreateEnum
CREATE TYPE "ReviewStore" AS ENUM ('APP_STORE', 'PLAY_STORE');

-- CreateTable
CREATE TABLE "ReviewSource" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "store" "ReviewStore" NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "developer" TEXT,
    "iconUrl" TEXT,
    "country" TEXT NOT NULL DEFAULT 'us',
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncNew" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewSource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReviewSource_workspaceId_idx" ON "ReviewSource"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewSource_workspaceId_store_externalId_country_key" ON "ReviewSource"("workspaceId", "store", "externalId", "country");

-- AddForeignKey
ALTER TABLE "ReviewSource" ADD CONSTRAINT "ReviewSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
