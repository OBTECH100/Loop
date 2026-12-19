"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Wand2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";

// Development shortcuts for the accounts created by `npm run db:seed`. The page only renders this outside production.
const DEMO = [
  { label: "Admin", email: "admin@demo.loop.test", password: "Demo-Admin-2026" },
  { label: "Analyst", email: "analyst@demo.loop.test", password: "Demo-Analyst-2026" },
  { label: "Viewer", email: "viewer@demo.loop.test", password: "Demo-Viewer-2026" },
];

/** Sits under the login card, so the card itself stays clean. */
export function DemoAccounts() {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function go(d: (typeof DEMO)[number]) {
    setBusy(d.label);
    const res = await signIn("credentials", { email: d.email, password: d.password, redirect: false });
    if (!res || res.error) {
      setBusy(null);
      return toast({ tone: "error", title: "Demo account not found", description: "Run npm run db:seed to create the demo accounts." });
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div
      className="flex items-center gap-2 rounded-full bg-surface-card/70 py-1 pl-3.5 pr-1 text-xs shadow-sm ring-1 ring-surface-line backdrop-blur"
      title="Development only"
    >
      <span className="flex items-center gap-1 text-ink-soft">
        <Wand2 size={12} aria-hidden="true" /> Demo
      </span>
      {DEMO.map((d) => (
        <button
          key={d.label}
          type="button"
          disabled={busy !== null}
          onClick={() => go(d)}
          className="rounded-full px-3 py-1 font-medium text-ink transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
        >
          {busy === d.label ? "…" : d.label}
        </button>
      ))}
    </div>
  );
}
