import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { SecurityOverview } from "@/services/security.service";

/** A plain-language summary: what is protecting this account, and what is still open. */
export function SecurityCheckup({ overview }: { overview: SecurityOverview }) {
  const items = [
    {
      ok: overview.emailVerified,
      title: "Email address confirmed",
      text: overview.emailVerified ? "We know this address is yours, so password resets reach you." : "Confirm your email so password resets can reach you.",
    },
    {
      ok: overview.twoFactor.enabled,
      title: "Two-factor authentication",
      text: overview.twoFactor.enabled
        ? `On. A stolen password alone cannot sign in. ${overview.twoFactor.recoveryCodesLeft} recovery ${overview.twoFactor.recoveryCodesLeft === 1 ? "code" : "codes"} left.`
        : "Off. Turn it on so a stolen password alone is not enough to get in.",
      href: overview.twoFactor.enabled ? undefined : "#two-factor",
    },
  ];
  const on = items.filter((i) => i.ok).length;
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Security checkup</h2>
          <p className="text-sm text-ink-soft">
            {on} of {items.length} protections on · signed in on {overview.deviceCount} {overview.deviceCount === 1 ? "device" : "devices"}
          </p>
        </div>
        <div className="h-2 w-40 overflow-hidden rounded-full bg-surface-sunken" role="img" aria-label={`${on} of ${items.length} protections on`}>
          <div className="h-full rounded-full bg-positive-500 transition-all" style={{ width: `${(on / items.length) * 100}%` }} />
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {items.map((i) => (
          <li key={i.title} className="flex items-start gap-3">
            {i.ok ? <CircleCheck size={18} className="mt-0.5 shrink-0 text-positive-600" aria-label="On" /> : <CircleAlert size={18} className="mt-0.5 shrink-0 text-negative-600" aria-label="Needs attention" />}
            <div>
              <p className="text-sm font-medium text-ink">{i.title}</p>
              <p className="text-sm text-ink-soft">
                {i.text}{" "}
                {i.href && (
                  <Link href={i.href} className="font-medium text-brand-600 hover:underline">
                    Set it up
                  </Link>
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
