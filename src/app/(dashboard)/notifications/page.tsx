import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/card";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { requirePageContext } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { getNotifications } from "@/services/notifications.service";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const ctx = await requirePageContext("workspace:read");
  const alerts = await getNotifications(ctx);
  return (
    <div>
      <PageHeader title="Notifications" description="Spikes, sentiment shifts and feedback that needs a look, calculated from your real data." />
      <NotificationCenter alerts={alerts} isAdmin={can(ctx.role, "members:manage")} />
    </div>
  );
}
