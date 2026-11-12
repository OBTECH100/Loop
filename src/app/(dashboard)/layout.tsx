import { AppShell } from "@/components/layout/app-shell";
import { requirePageContext } from "@/lib/guards";
import { getShellSignals } from "@/services/shell.service";
import { getCurrentWorkspace } from "@/services/workspace.service";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageContext();
  const [ws, signals] = await Promise.all([getCurrentWorkspace(ctx), getShellSignals(ctx)]);
  return (
    <AppShell user={{ name: ctx.name, email: ctx.email, role: ctx.role }} workspaceName={ws.name} signals={signals}>
      {children}
    </AppShell>
  );
}
