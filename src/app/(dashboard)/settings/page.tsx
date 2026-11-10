import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { WorkspaceForm } from "@/components/settings/workspace-form";
import { MembersPanel } from "@/components/settings/members-panel";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { getCurrentWorkspace, listMembers } from "@/services/workspace.service";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { AiToolsPanel } from "@/components/ai/ai-tools-panel";
import { getAIStatus } from "@/lib/ai";
import { prisma } from "@/lib/prisma";
import { countUnembedded } from "@/lib/vector";
import { getQueueStats } from "@/services/classification.service";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requirePageContext("workspace:read");
  const ws = await getCurrentWorkspace(ctx);
  const isAdmin = can(ctx.role, "members:manage");
  const members = isAdmin ? await listMembers(ctx) : [];
  const ai = getAIStatus();
  const queue = await getQueueStats(ctx);
  const unindexed = ai.configured ? await countUnembedded(prisma, ctx.workspaceId, ai.embeddingModel) : null;

  return (
    <>
      <PageHeader title="Settings" description="Manage your workspace and the people who can access it." />
      <div className="space-y-8">
        <Card className="p-6">
          <h2 className="mb-4 font-medium text-ink">Workspace</h2>
          <WorkspaceForm name={ws.name} canEdit={can(ctx.role, "workspace:update")} />
          <p className="mt-4 text-sm text-ink-soft">
            {ws._count.users} {ws._count.users === 1 ? "member" : "members"} · {ws._count.feedback.toLocaleString()} feedback items
          </p>
        </Card>
        <section id="ai-tools" aria-labelledby="ai-heading">
          <h2 id="ai-heading" className="mb-3 font-medium text-ink">
            AI
          </h2>
          <AiModeNotice />
          {ai.configured && (
            <p className="mb-3 text-sm text-ink-soft">
              Provider: <strong>{ai.provider}</strong> · model: {ai.llmModel} · embeddings: {ai.embeddingModel}
              {ai.live ? "" : " (offline)"}
            </p>
          )}
          <AiToolsPanel pending={queue.pending} unindexed={unindexed} canRun={can(ctx.role, "ai:run")} />
        </section>
        {isAdmin && (
          <section aria-labelledby="team-heading">
            <h2 id="team-heading" className="mb-3 font-medium text-ink">
              Team
            </h2>
            <MembersPanel currentUserId={ctx.userId} members={members.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))} />
          </section>
        )}
      </div>
    </>
  );
}
