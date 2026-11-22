"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { CornerDownLeft, FilePlus2, LogOut, MessageSquarePlus, Moon, Search, Sun, Upload, type LucideIcon } from "lucide-react";
import { useTheme } from "@/components/ui/theme";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/components/layout/nav";
import type { Role } from "@prisma/client";
import { can } from "@/lib/permissions";

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  group: "Search" | "Go to" | "Actions";
  icon: LucideIcon;
  run: () => void;
}

/** Ctrl/⌘ + K (or "/") opens a single place to jump anywhere, run an action, or search feedback. */
export function CommandPalette({
  items,
  role,
  open,
  setOpen,
}: {
  items: NavItem[];
  role: Role;
  open: boolean;
  setOpen: (o: boolean) => void;
}) {
  const router = useRouter();
  const { resolved, toggle } = useTheme();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const openInbox = useCallback(
    (kind: "add" | "import") => {
      setOpen(false);
      if (window.location.pathname === "/inbox") window.dispatchEvent(new CustomEvent("loop:open", { detail: kind }));
      else router.push(`/inbox#${kind}`);
    },
    [router, setOpen],
  );
  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router, setOpen],
  );

  const all = useMemo<Cmd[]>(() => {
    const nav: Cmd[] = items.map((n) => ({ id: `go-${n.href}`, label: n.label, group: "Go to", icon: n.icon, run: () => go(n.href) }));
    const actions: Cmd[] = [];
    if (can(role, "feedback:write")) {
      actions.push(
        { id: "add", label: "Add feedback", hint: "Inbox", group: "Actions", icon: MessageSquarePlus, run: () => openInbox("add") },
        { id: "import", label: "Import feedback from CSV", hint: "Inbox", group: "Actions", icon: Upload, run: () => openInbox("import") },
      );
    }
    if (can(role, "reports:create"))
      actions.push({
        id: "report",
        label: "Generate a report",
        hint: "Reports",
        group: "Actions",
        icon: FilePlus2,
        run: () => go("/reports"),
      });
    actions.push(
      {
        id: "theme",
        label: resolved === "dark" ? "Switch to light theme" : "Switch to dark theme",
        group: "Actions",
        icon: resolved === "dark" ? Sun : Moon,
        run: () => {
          toggle();
          setOpen(false);
        },
      },
      { id: "logout", label: "Log out", group: "Actions", icon: LogOut, run: () => signOut({ callbackUrl: "/" }) },
    );
    return [...nav, ...actions];
  }, [items, role, go, openInbox, resolved, toggle, setOpen]);

  const results = useMemo<Cmd[]>(() => {
    const term = q.trim().toLowerCase();
    const matches = term ? all.filter((c) => c.label.toLowerCase().includes(term)) : all;
    const search: Cmd[] = term
      ? [
          {
            id: "search",
            label: `Search feedback for “${q.trim()}”`,
            group: "Search",
            icon: Search,
            run: () => go(`/inbox?q=${encodeURIComponent(q.trim())}`),
          },
        ]
      : [];
    return [...search, ...matches];
  }, [all, q, go]);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);
  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = /input|textarea|select/i.test(t.tagName) || t.isContentEditable;
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === "/" && !typing && !open) {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === "Escape" && open) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[active]?.run();
    }
  };

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-surface-line bg-surface-card shadow-pop"
          >
            <div className="flex items-center gap-3 border-b border-surface-line px-4">
              <Search size={17} className="text-ink-faint" aria-hidden="true" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onInputKey}
                role="combobox"
                aria-expanded="true"
                aria-controls="cmd-list"
                aria-activedescendant={results[active] ? `cmd-${results[active]!.id}` : undefined}
                aria-label="Search or jump to"
                placeholder="Search feedback, jump to a page, or run an action…"
                className="h-14 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-faint focus:outline-none"
              />
              <kbd className="rounded border border-surface-line px-1.5 py-0.5 text-[10px] text-ink-faint">esc</kbd>
            </div>
            <ul id="cmd-list" ref={listRef} role="listbox" className="scroll-thin max-h-[22rem] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink-soft">Nothing matches “{q}”.</li>}
              {results.map((c, i) => {
                const header = c.group !== lastGroup ? c.group : null;
                lastGroup = c.group;
                const Icon = c.icon;
                return (
                  <li key={c.id} role="presentation">
                    {header && <p className="px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-ink-faint">{header}</p>}
                    <button
                      id={`cmd-${c.id}`}
                      role="option"
                      aria-selected={i === active}
                      data-idx={i}
                      onMouseMove={() => setActive(i)}
                      onClick={c.run}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                        i === active ? "bg-brand-50 text-ink" : "text-ink",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                          i === active ? "bg-brand-solid text-white" : "bg-surface-sunken text-ink-soft",
                        )}
                      >
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <span className="flex-1 truncate">{c.label}</span>
                      {c.hint && <span className="text-xs text-ink-faint">{c.hint}</span>}
                      {i === active && <CornerDownLeft size={14} className="text-ink-faint" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center gap-4 border-t border-surface-line bg-surface px-4 py-2 text-[11px] text-ink-faint">
              <span>↑↓ to move</span>
              <span>Enter to select</span>
              <span className="ml-auto">Ctrl/⌘ K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
