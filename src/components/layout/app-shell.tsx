"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, ChevronRight, ChevronsLeft, ChevronsUpDown, HelpCircle, LogOut, Menu, Search, X } from "lucide-react";
import { Wordmark, LoopMark } from "@/components/ui/wordmark";
import { Popover, menuItemClass } from "@/components/ui/menu";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { CRUMB_LABEL, NAV, type NavItem } from "@/components/layout/nav";
import type { ShellSignals } from "@/services/shell.service";
import type { Role } from "@prisma/client";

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
          className="absolute -right-3 top-[72px] flex h-6 w-6 items-center justify-center rounded-full border border-surface-line bg-white text-ink-soft shadow-sm hover:text-ink"
        >
          <ChevronsLeft size={14} className={cn("transition-transform", collapsed && "rotate-180")} />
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
        <Header signals={signals} pathname={pathname} onMenu={() => setMobileOpen(true)} />
        <main id="main" data-app-main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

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
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-600 text-xs font-semibold">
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
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-xs font-semibold text-white">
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
          )}
        </Popover>
      </div>
    </>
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
        active ? "text-white" : "text-navy-200 hover:bg-navy-800/70 hover:text-white",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-lg bg-navy-700"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {active && <span className="absolute -left-3 top-2 h-5 w-1 rounded-r-full bg-brand-500" aria-hidden="true" />}
      <Icon size={18} aria-hidden="true" className={cn("relative", item.ai && !active && "text-ai-500")} />
      {collapsed ? <span className="sr-only">{item.label}</span> : <span className="relative">{item.label}</span>}
      {!collapsed && item.ai && (
        <span className="relative ml-auto rounded bg-ai-700/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#C4B0F5]">AI</span>
      )}
      {collapsed && <Tip>{item.label}</Tip>}
    </Link>
  );
}

function Header({ signals, pathname, onMenu }: { signals: ShellSignals; pathname: string; onMenu: () => void }) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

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
  const alerts = signals.spikes.length + (signals.newCount > 0 ? 1 : 0);

  return (
    <header
      data-app-chrome
      className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-surface-line bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8"
    >
      <button onClick={onMenu} aria-label="Open menu" className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken lg:hidden">
        <Menu size={20} />
      </button>
      <Link href="/dashboard" className="lg:hidden" aria-label="LOOP home">
        <LoopMark className="text-navy-900" />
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

      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(q.trim() ? `/inbox?q=${encodeURIComponent(q.trim())}` : "/inbox");
        }}
        className="relative ml-auto hidden w-full max-w-xs sm:block"
      >
        <label htmlFor="global-search" className="sr-only">
          Search feedback
        </label>
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
        <input
          id="global-search"
          ref={searchRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search feedback"
          className="h-9 w-full rounded-lg border border-surface-line bg-surface pl-9 pr-8 text-sm placeholder:text-ink-faint focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-surface-line bg-white px-1.5 text-[10px] text-ink-faint">
          /
        </kbd>
      </form>

      <div className="ml-auto flex items-center gap-1 sm:ml-0">
        <Link href="/inbox" aria-label="Search feedback" className="rounded-lg p-2 text-ink-soft hover:bg-surface-sunken sm:hidden">
          <Search size={19} />
        </Link>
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
              {alerts > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-negative-500 ring-2 ring-white" />}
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
                  {signals.newCount > 0 && (
                    <li>
                      <Link href="/inbox?status=NEW" onClick={close} className={menuItemClass}>
                        <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                        <span>
                          {signals.newCount.toLocaleString()} new {signals.newCount === 1 ? "item needs" : "items need"} review
                        </span>
                      </Link>
                    </li>
                  )}
                  {signals.spikes.map((s) => (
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
          ["Keyboard", "Press / anywhere to jump to search. Press Esc to close panels and dialogs."],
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
