import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/card";
import { SecurityCheckup } from "@/components/security/security-checkup";
import { TwoFactorCard } from "@/components/security/two-factor-card";
import { SessionsCard } from "@/components/security/sessions-card";
import { ActivityList } from "@/components/security/activity-list";
import { requirePageContext } from "@/lib/guards";
import { getSecurityOverview } from "@/services/security.service";
import { listSessions } from "@/services/session.service";
import { listMyActivity } from "@/services/audit.service";

export const metadata: Metadata = { title: "Security" };
export const dynamic = "force-dynamic";

export default async function SecurityPage() {
  const ctx = await requirePageContext("workspace:read"); // every role manages its own security
  const [overview, sessions, activity] = await Promise.all([getSecurityOverview(ctx), listSessions(ctx), listMyActivity(ctx, 15)]);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Security" description="Protect your account, see where you’re signed in, and review recent activity." />
      <SecurityCheckup overview={overview} />
      <TwoFactorCard enabled={overview.twoFactor.enabled} enabledAt={overview.twoFactor.enabledAt?.toISOString() ?? null} recoveryCodesLeft={overview.twoFactor.recoveryCodesLeft} />
      <SessionsCard
        sessions={sessions.map((s) => ({ id: s.id, device: s.device, ip: s.ip, lastSeenAt: s.lastSeenAt.toISOString(), current: s.current }))}
      />
      <Card className="p-6">
        <h2 className="text-[15px] font-semibold text-ink">Recent activity</h2>
        <p className="text-sm text-ink-soft">Sign-ins and changes to your account. If something here isn’t you, change your password and sign out your other devices.</p>
        <div className="mt-2">
          <ActivityList events={activity} empty="No activity recorded yet." />
        </div>
      </Card>
      <p className="text-sm text-ink-soft">
        Need to change your password?{" "}
        <Link href="/settings" className="font-medium text-brand-600 hover:underline">
          Go to Settings
        </Link>
        .
      </p>
    </div>
  );
}
