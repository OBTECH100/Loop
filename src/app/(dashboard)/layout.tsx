import { AppShell } from "@/components/layout/app-shell";
import { requirePageContext } from "@/lib/guards";
import { getCurrentWorkspace } from "@/services/workspace.service";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageContext();
  const ws = await getCurrentWorkspace(ctx);
  return (
    <AppShell user={{ name: ctx.name, role: ctx.role }} workspaceName={ws.name}>
      {children}
    </AppShell>
  );
}
