"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { FileText, Inbox, LayoutDashboard, Lightbulb, LogOut, Menu, Settings, Sparkles, Tags, Users, X } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/labels";
import type { Role } from "@prisma/client";

// Only pages that exist are listed.
const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/insights", label: "Insights", icon: Lightbulb },
  { href: "/inbox", label: "Feedback inbox", icon: Inbox },
  { href: "/themes", label: "Themes", icon: Tags },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/ask-loop", label: "Ask LOOP", icon: Sparkles },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  user,
  workspaceName,
  children,
}: {
  user: { name: string; role: Role };
  workspaceName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex-1 space-y-1 px-3" aria-label="Main">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-navy-700 text-white" : "text-navy-200 hover:bg-navy-800 hover:text-white",
            )}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr] print:block">
      {/* Desktop sidebar */}
      <aside className="hidden flex-col bg-navy-900 py-5 lg:flex print:hidden">
        <div className="mb-6 px-5">
          <Wordmark href="/dashboard" light />
        </div>
        {nav}
        <Account user={user} workspaceName={workspaceName} />
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="flex h-14 items-center justify-between bg-navy-900 px-4 lg:hidden print:hidden">
        <Wordmark href="/dashboard" light />
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-2 text-white hover:bg-navy-800">
          <Menu size={22} />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="relative flex h-full w-64 flex-col bg-navy-900 py-5">
            <div className="mb-6 flex items-center justify-between px-5">
              <Wordmark href="/dashboard" light />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-1 text-white hover:bg-navy-800">
                <X size={20} />
              </button>
            </div>
            {nav}
            <Account user={user} workspaceName={workspaceName} />
          </aside>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8 print:p-0">{children}</main>
    </div>
  );
}

function Account({ user, workspaceName }: { user: { name: string; role: Role }; workspaceName: string }) {
  return (
    <div className="mt-6 border-t border-navy-800 px-5 pt-4">
      <p className="truncate text-sm font-medium text-white">{user.name}</p>
      <p className="truncate text-xs text-navy-300">
        {ROLE_LABEL[user.role]} · {workspaceName}
      </p>
      <button onClick={() => signOut({ callbackUrl: "/" })} className="mt-3 flex items-center gap-2 text-sm text-navy-200 hover:text-white">
        <LogOut size={16} aria-hidden="true" /> Log out
      </button>
    </div>
  );
}
