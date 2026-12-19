import { BarChart3, Bell, FileText, Inbox, LayoutDashboard, type LucideIcon, Settings, Smartphone, ShieldCheck, Sparkles, Tags } from "lucide-react";
import type { Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  ai?: boolean;
}

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Feedback Inbox", icon: Inbox },
  { href: "/sources", label: "Review sources", icon: Smartphone },
  { href: "/themes", label: "Themes", icon: Tags },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/ask-loop", label: "Ask LOOP", icon: Sparkles, ai: true },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/admin", label: "Administration", icon: ShieldCheck, permission: "members:manage" },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const CRUMB_LABEL: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.href.slice(1), n.label]));
