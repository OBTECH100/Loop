import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/card";
import { RoleBadge } from "@/components/ui/badge";
import { WorkspaceForm } from "@/components/settings/workspace-form";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
<<<<<<< HEAD
import { getCurrentWorkspace, listMembers } from "@/services/workspace.service";
import { AiModeNotice } from "@/components/ai/ai-mode-notice";
import { AiToolsPanel } from "@/components/ai/ai-tools-panel";
import { getAIStatus } from "@/lib/ai";
import { prisma } from "@/lib/prisma";
import { countUnembedded } from "@/lib/vector";
import { getQueueStats } from "@/services/classification.service";
=======
import { getCurrentWorkspace } from "@/services/workspace.service";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requirePageContext("workspace:read");
  const ws = await getCurrentWorkspace(ctx);
  const isAdmin = can(ctx.role, "members:manage");
<<<<<<< HEAD
  const members = isAdmin ? await listMembers(ctx) : [];
  const ai = getAIStatus();
  const queue = await getQueueStats(ctx);
  const unindexed = ai.configured ? await countUnembedded(prisma, ctx.workspaceId, ai.embeddingModel) : null;
=======
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Your account and workspace information." />

      <Card className="p-6">
        <h2 className="mb-1 text-[15px] font-semibold text-ink">Workspace</h2>
        <p className="mb-4 text-sm text-ink-soft">
          {ws._count.users} {ws._count.users === 1 ? "member" : "members"} · {ws._count.feedback.toLocaleString()} feedback items
        </p>
        <WorkspaceForm name={ws.name} canEdit={can(ctx.role, "workspace:update")} />
      </Card>

      <Card className="p-6">
        <h2 className="mb-4 text-[15px] font-semibold text-ink">Your account</h2>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
          <dt className="text-ink-soft">Name</dt>
          <dd className="text-ink">{ctx.name}</dd>
          <dt className="text-ink-soft">Email</dt>
          <dd className="text-ink">{ctx.email}</dd>
          <dt className="text-ink-soft">Role</dt>
          <dd>
            <RoleBadge role={ctx.role} />
          </dd>
        </dl>
      </Card>

      <Card className="p-6">
        <h2 className="mb-1 text-[15px] font-semibold text-ink">Password</h2>
        <p className="mb-4 text-sm text-ink-soft">
          Change the password you use to log in. If an admin gave you a temporary one, replace it here.
        </p>
        <ChangePasswordForm />
      </Card>

      {isAdmin && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-6">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Team settings</h2>
            <p className="text-sm text-ink-soft">Invite people, change roles and remove access.</p>
          </div>
          <Link href="/admin" className="text-sm font-medium text-brand-600 hover:underline">
            Open Administration
          </Link>
        </Card>
<<<<<<< HEAD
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
=======
      )}
    </div>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}
