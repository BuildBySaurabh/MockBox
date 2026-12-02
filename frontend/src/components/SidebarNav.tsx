import {
  Activity, ChevronDown, CircleDot, Database, FileJson, Flame, History, Inbox, LayoutDashboard, Link2, ListChecks,
  Power, RotateCw, Route, ScrollText, Server, Settings, ShieldCheck, Terminal, Webhook, Workflow,
} from "lucide-react";
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "@/utils/cn";
import { readLocalValue, writeLocalValue } from "@/utils/storage";

// Only implemented screens are listed.
export const NAV_GROUPS = [
  { title: "Workspace", items: [
    { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/endpoints", label: "Mock Endpoints", icon: Route },
    { to: "/requests", label: "Request Inspector", icon: Activity },
  ] },
  { title: "Webhook Tools", items: [
    { to: "/webhooks", label: "Webhook Inspector", icon: Webhook, end: true },
    { to: "/webhooks/endpoints", label: "Webhook Endpoints", icon: Link2 },
    { to: "/webhooks/events", label: "Webhook Events", icon: Inbox },
    { to: "/webhooks/replays", label: "Replay History", icon: RotateCw },
  ] },
  { title: "Testing & Reliability", items: [
    { to: "/chaos", label: "Chaos Dashboard", icon: Flame, end: true },
    { to: "/chaos/rules", label: "Chaos Rules", icon: ListChecks },
    { to: "/chaos/endpoints", label: "Rules by Endpoint", icon: Workflow },
    { to: "/chaos/logs", label: "Execution Logs", icon: ScrollText },
    { to: "/chaos/controls", label: "Global Controls", icon: Power },
  ] },
  { title: "Advanced Tools", items: [
    { to: "/traffic", label: "Traffic Recorder", icon: CircleDot, end: true },
    { to: "/traffic/replays", label: "Traffic Replays", icon: History },
    { to: "/openapi", label: "OpenAPI Import", icon: FileJson },
    { to: "/environments", label: "Environments", icon: Server },
  ] },
  { title: "Developer Tools", items: [{ to: "/developer", label: "CLI & CI/CD", icon: Terminal }] },
  { title: "Settings", items: [
    { to: "/settings", label: "General", icon: Settings, end: true },
    { to: "/settings/security", label: "Security", icon: ShieldCheck },
    { to: "/settings/data", label: "Data Management", icon: Database },
  ] },
];

export function SidebarNav() {
  const [closed, setClosed] = useState<string[]>(() => (readLocalValue("mockbox.nav.closed") ?? "").split("|").filter(Boolean));
  const toggle = (title: string) => {
    const next = closed.includes(title) ? closed.filter((t) => t !== title) : [...closed, title];
    setClosed(next);
    writeLocalValue("mockbox.nav.closed", next.join("|"));
  };
  return (
    <nav aria-label="Main" className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
      {NAV_GROUPS.map((group) => {
        const open = !closed.includes(group.title);
        return (
          <div key={group.title}>
            <button type="button" aria-expanded={open} onClick={() => toggle(group.title)} className="flex w-full items-center justify-between rounded-md px-2.5 py-1 text-xs font-medium text-muted hover:text-fg">
              {group.title}<ChevronDown className={cn("size-3 transition-transform", !open && "-rotate-90")} />
            </button>
            {open && group.items.map(({ to, label, icon: Icon, ...item }) => (
              <NavLink key={to} to={to} end={"end" in item}
                className={({ isActive }) => cn("flex items-center gap-2.5 rounded-md px-2.5 py-1.5",
                  isActive ? "bg-raised font-medium text-fg" : "text-muted hover:bg-raised/60 hover:text-fg")}>
                <Icon className="size-4" /> {label}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );
}
