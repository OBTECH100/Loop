import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { MembersPanel } from "@/components/settings/members-panel";
import { ResetRequestsPanel } from "@/components/settings/reset-requests-panel";
import { RoleBadge } from "@/components/ui/badge";
import { requirePageContext } from "@/lib/guards";
import { listMembers } from "@/services/workspace.service";
import { listResetRequests } from "@/services/password.service";
import type { Role } from "@prisma/client";

export const metadata: Metadata = { title: "Administration" };
export const dynamic = "force-dynamic";

const ROLE_INFO: { role: Role; text: string }[] = [
  { role: "ADMIN", text: "Manage the workspace and team, plus everything an analyst can do." },
  { role: "ANALYST", text: "Add, import, classify and manage feedback, and create reports." },
  { role: "VIEWER", text: "Read feedback, analytics and reports. No changes." },
];

export default async function AdminPage() {
  const ctx = await requirePageContext("members:manage");
  const [members, resets] = await Promise.all([listMembers(ctx), listResetRequests(ctx)]);
  return (
    <div className="space-y-6">
      <PageHeader title="Administration" description="Manage who can access this workspace and what they can do." />
      {resets.length > 0 && <ResetRequestsPanel requests={resets} />}
      <MembersPanel currentUserId={ctx.userId} members={members.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))} />
      <Card className="p-5">
        <h2 className="text-[15px] font-semibold text-ink">Roles</h2>
        <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {ROLE_INFO.map((r) => (
            <li key={r.role} className="space-y-1.5">
              <RoleBadge role={r.role} />
              <p className="text-sm text-ink-soft">{r.text}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
