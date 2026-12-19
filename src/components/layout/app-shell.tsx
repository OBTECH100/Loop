"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
<<<<<<< HEAD
import { FileText, Inbox, LayoutDashboard, Lightbulb, LogOut, Menu, Settings, Sparkles, Tags, Users, X } from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
=======
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, ChevronRight, ChevronsLeft, ChevronsUpDown, HelpCircle, LogOut, Menu, Search, X } from "lucide-react";
import { Wordmark, LoopMark } from "@/components/ui/wordmark";
import { Popover, menuItemClass } from "@/components/ui/menu";
import { Dialog } from "@/components/ui/dialog";
import { ThemeToggle } from "@/components/ui/theme";
import { CommandPalette } from "@/components/layout/command-palette";
import { RouteProgress } from "@/components/layout/route-progress";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { useNotificationPrefs } from "@/components/notifications/use-notification-prefs";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { CRUMB_LABEL, NAV, type NavItem } from "@/components/layout/nav";
import type { ShellSignals } from "@/services/shell.service";
import type { Role } from "@prisma/client";

<<<<<<< HEAD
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
=======
interface User {
  name: string;
  email: string;
  role: Role;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd

export function AppShell({
  user,
  workspaceName,
  signals,
  children,
}: {
  user: User;
  workspaceName: string;
  signals: ShellSignals;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("loop.sidebar") === "collapsed");
    } catch {
      /* storage unavailable: keep default */
    }
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem("loop.sidebar", c ? "open" : "collapsed");
      } catch {
        /* ignore */
      }
      return !c;
    });

  const items = NAV.filter((n) => !n.permission || can(user.role, n.permission));

  return (
<<<<<<< HEAD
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
=======
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <motion.aside
        data-app-chrome
        initial={false}
        animate={{ width: collapsed ? 72 : 256 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="fixed inset-y-0 left-0 z-30 hidden flex-col bg-navy-900 lg:flex"
      >
        <SidebarBody
          items={items}
          collapsed={collapsed}
          user={user}
          workspaceName={workspaceName}
          onHelp={() => setHelp(true)}
          pathname={pathname}
        />
        <button
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3 top-[72px] flex h-6 w-6 items-center justify-center rounded-full border border-surface-line bg-surface-card text-ink-soft shadow-sm hover:text-ink"
        >
          <ChevronsLeft size={14} className={cn("transition-transform", collapsed && "rotate-180")} />
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
        </button>
      </motion.aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <motion.button
              className="absolute inset-0 bg-navy-950/60"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="relative flex h-full w-72 max-w-[85vw] flex-col bg-navy-900"
            >
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 rounded-lg p-1.5 text-navy-200 hover:bg-navy-800"
              >
                <X size={18} />
              </button>
              <SidebarBody
                items={items}
                collapsed={false}
                user={user}
                workspaceName={workspaceName}
                onHelp={() => {
                  setMobileOpen(false);
                  setHelp(true);
                }}
                pathname={pathname}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
        <Header signals={signals} pathname={pathname} onMenu={() => setMobileOpen(true)} onPalette={() => setPalette(true)} />
        <main id="main" data-app-main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      <MobileTabBar items={items} onMore={() => setMobileOpen(true)} pathname={pathname} />
      <CommandPalette items={items} role={user.role} open={palette} setOpen={setPalette} />
      <RouteProgress />
      <HelpDialog open={help} onClose={() => setHelp(false)} />
    </div>
  );
}

function SidebarBody({
  items,
  collapsed,
  user,
  workspaceName,
  onHelp,
  pathname,
}: {
  items: NavItem[];
  collapsed: boolean;
  user: User;
  workspaceName: string;
  onHelp: () => void;
  pathname: string;
}) {
  return (
    <>
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center" : "px-5")}>
        <Wordmark href="/dashboard" light iconOnly={collapsed} />
      </div>

      <div className={cn("pb-3", collapsed ? "px-3" : "px-3")}>
        <Popover
          label="Workspace"
          align="left"
          className="w-64"
          trigger={({ toggle, props }) => (
            <button
              onClick={toggle}
              {...props}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg bg-navy-800 p-2 text-left text-white transition-colors hover:bg-navy-700",
                collapsed && "justify-center",
              )}
              aria-label={`Workspace: ${workspaceName}`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-solid text-xs font-semibold">
                {initials(workspaceName)}
              </span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{workspaceName}</span>
                    <span className="block truncate text-[11px] text-navy-300">{ROLE_LABEL[user.role]}</span>
                  </span>
                  <ChevronsUpDown size={14} className="shrink-0 text-navy-300" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        >
          {(close) => (
            <div className="p-1">
              <p className="px-2 pb-1.5 pt-1 text-xs font-medium uppercase tracking-wide text-ink-soft">Workspace</p>
              <div className="flex items-center gap-2.5 rounded-lg bg-surface-sunken px-2.5 py-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-solid text-xs font-semibold text-white">
                  {initials(workspaceName)}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{workspaceName}</span>
                <Check size={15} className="text-brand-600" aria-label="Current workspace" />
              </div>
              <p className="px-2 pb-1 pt-2 text-xs text-ink-soft">
                Your account belongs to one workspace. Switching between several workspaces is not available yet.
              </p>
              <Link href="/settings" onClick={close} className={menuItemClass}>
                Workspace settings
              </Link>
            </div>
          )}
        </Popover>
      </div>

      <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
        {items.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            collapsed={collapsed}
            active={pathname === item.href || pathname.startsWith(`${item.href}/`)}
          />
        ))}
      </nav>

      <div className="space-y-1 border-t border-navy-800 p-3">
        <button
          onClick={onHelp}
          className={cn(
            "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-navy-200 transition-colors hover:bg-navy-800 hover:text-white",
            collapsed && "justify-center px-0",
          )}
        >
          <HelpCircle size={18} aria-hidden="true" />
          {!collapsed ? "Help and support" : <span className="sr-only">Help and support</span>}
          {collapsed && <Tip>Help and support</Tip>}
        </button>
        <Popover
          label="Account"
          align="left"
          className="bottom-full mb-2 mt-0 w-64"
          trigger={({ toggle, props }) => (
            <button
              onClick={toggle}
              {...props}
              className={cn("flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-navy-800", collapsed && "justify-center")}
              aria-label={`Account: ${user.name}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-700 text-xs font-semibold text-white">
                {initials(user.name)}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{user.name}</span>
                  <span className="block truncate text-[11px] text-navy-300">{user.email}</span>
                </span>
              )}
            </button>
          )}
        >
          {(close) => (
            <div className="p-1">
              <div className="px-2.5 py-2">
                <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                <p className="truncate text-xs text-ink-soft">
                  {user.email} · {ROLE_LABEL[user.role]}
                </p>
              </div>
              <Link href="/settings" onClick={close} className={menuItemClass}>
                Account and settings
              </Link>
              <button onClick={() => signOut({ callbackUrl: "/" })} className={cn(menuItemClass, "text-negative-700")}>
                <LogOut size={16} aria-hidden="true" /> Log out
              </button>
            </div>
<<<<<<< HEAD
            {nav}
            <Account user={user} workspaceName={workspaceName} />
          </aside>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8 print:p-0">{children}</main>
    </div>
=======
          )}
        </Popover>
      </div>
    </>
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-navy-950 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-pop transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

function NavLink({ item, collapsed, active }: { item: NavItem; collapsed: boolean; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        collapsed && "justify-center px-0",
        active ? "text-white" : "text-navy-200 hover:bg-white/5 hover:text-white",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-lg bg-white/10"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <Icon size={18} aria-hidden="true" className={cn("relative", item.ai && !active && "text-ai-500")} />
      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="relative">{item.label}</span>}
      {!collapsed && item.ai && (
        <span className="relative ml-auto rounded bg-ai-700/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#C4B0F5]">AI</span>
      )}
      {collapsed && <Tip>{item.label}</Tip>}
    </Link>
  );
}

function Header({
  signals,
  pathname,
  onMenu,
  onPalette,
}: {
  signals: ShellSignals;
  pathname: string;
  onMenu: () => void;
  onPalette: () => void;
}) {
  const parts = pathname.split("/").filter(Boolean);
  const crumbs = parts.map((p, i) => ({
    href: `/${parts.slice(0, i + 1).join("/")}`,
    label:
      i === 0
        ? (CRUMB_LABEL[p] ?? p)
        : parts[0] === "inbox"
          ? "Feedback"
          : parts[0] === "themes"
            ? "Theme"
            : parts[0] === "reports"
              ? "Report"
              : p,
  }));
  const title = crumbs[0]?.label ?? "LOOP";
  const { muted } = useNotificationPrefs();
  const showSpikes = !muted.includes("spike");
  const showReview = !muted.includes("review") && signals.newCount > 0;
  const showAdmin = !muted.includes("admin") && signals.resetRequests > 0;
  const alerts = (showSpikes ? signals.spikes.length : 0) + (showReview ? 1 : 0) + (showAdmin ? 1 : 0);

  return (
    <header
      data-app-chrome
      className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-surface-line bg-surface-card/90 px-4 backdrop-blur-md sm:px-6 lg:px-8"
    >
      <button onClick={onMenu} aria-label="Open menu" className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken lg:hidden">
        <Menu size={20} />
      </button>
      <Link href="/dashboard" className="lg:hidden" aria-label="LOOP home">
        <LoopMark className="text-ink" />
      </Link>

      <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
        {crumbs.map((c, i) => (
          <span key={c.href} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} className="text-ink-faint" aria-hidden="true" />}
            {i === crumbs.length - 1 ? (
              <span aria-current="page" className="truncate font-semibold text-ink">
                {c.label}
              </span>
            ) : (
              <Link href={c.href} className="truncate text-ink-soft hover:text-ink">
                {c.label}
              </Link>
            )}
          </span>
        ))}
      </nav>
      <span className="truncate text-sm font-semibold text-ink md:hidden">{title}</span>

      <button
        onClick={onPalette}
        aria-label="Search or jump to (Ctrl K)"
        className="group ml-auto hidden h-9 w-full max-w-xs items-center gap-2 rounded-lg border border-surface-line bg-surface px-3 text-sm text-ink-faint transition-colors hover:border-brand-500/50 hover:bg-surface-card sm:flex"
      >
        <Search size={15} aria-hidden="true" />
        <span className="flex-1 text-left">Search or jump to…</span>
        <kbd className="rounded border border-surface-line bg-surface-card px-1.5 text-[10px]">Ctrl K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-0.5 sm:ml-0">
        <button
          onClick={onPalette}
          aria-label="Search or jump to"
          className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken sm:hidden"
        >
          <Search size={19} />
        </button>
        <ThemeToggle />
        <Popover
          label="Notifications"
          className="w-80"
          trigger={({ toggle, props }) => (
            <button
              onClick={toggle}
              {...props}
              aria-label={alerts ? `Notifications (${alerts})` : "Notifications"}
              className="relative rounded-lg p-2 text-ink-soft hover:bg-surface-sunken hover:text-ink"
            >
              <Bell size={19} />
              {alerts > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-2 w-2">
                                    <span className="relative h-2 w-2 rounded-full bg-negative-500 ring-2 ring-surface-card" />
                </span>
              )}
            </button>
          )}
        >
          {(close) => (
            <div className="p-1">
              <p className="px-2.5 pb-1 pt-1.5 text-sm font-semibold text-ink">Notifications</p>
              {alerts === 0 ? (
                <p className="px-2.5 py-4 text-sm text-ink-soft">You are all caught up.</p>
              ) : (
                <ul>
                  {showReview && (
                    <li>
                      <Link href="/inbox?status=NEW" onClick={close} className={menuItemClass}>
                        <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                        <span>
                          {signals.newCount.toLocaleString()} new {signals.newCount === 1 ? "item needs" : "items need"} review
                        </span>
                      </Link>
                    </li>
                  )}
                  {showAdmin && (
                    <li>
                      <Link href="/admin" onClick={close} className={menuItemClass}>
                        <span className="h-2 w-2 shrink-0 rounded-full bg-neutral-500" aria-hidden="true" />
                        <span>
                          {signals.resetRequests} password reset {signals.resetRequests === 1 ? "request is" : "requests are"} waiting
                        </span>
                      </Link>
                    </li>
                  )}
                  {(showSpikes ? signals.spikes : []).map((s) => (
                    <li key={s.id}>
                      <Link href={`/themes/${s.id}`} onClick={close} className={menuItemClass}>
                        <span className="h-2 w-2 shrink-0 rounded-full bg-negative-500" aria-hidden="true" />
                        <span>
                          “{s.name}” is spiking (+{s.change} vs previous period)
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/notifications" onClick={close} className={cn(menuItemClass, "mt-1 justify-center border-t border-surface-line text-brand-700")}>
                View all notifications
              </Link>
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}

function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Help and support" description="Quick answers about working in LOOP.">
      <dl className="space-y-4 text-sm">
        {[
          ["Add feedback", "Open the Feedback Inbox and choose Add feedback, Import CSV, or Simulate channels for sample data."],
          ["CSV format", "Download the template from the Import CSV dialog. Files up to 2 MB and 5,000 rows are supported."],
          [
            "Why is sentiment empty?",
            "Sentiment and themes are filled in by AI classification, which arrives with the AI release. Demo records ship with seed labels.",
          ],
          ["Roles", "Admins manage the workspace and team, analysts work with feedback, viewers have read-only access."],
          ["Keyboard", "Press Ctrl+K (or /) anywhere to search or jump to a page. Press Esc to close panels and dialogs."],
        ].map(([t, d]) => (
          <div key={t}>
            <dt className="font-medium text-ink">{t}</dt>
            <dd className="mt-0.5 text-ink-soft">{d}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
