import { FolderGit2, Menu, Moon, Search, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ActivityButton, EnvironmentSelector, Indicators, QuickCreate, SettingsLink } from "@/components/HeaderTools";
import { SearchDialog } from "@/components/SearchDialog";
import { NAV_GROUPS, SidebarNav } from "@/components/SidebarNav";
import { StatusBarProvider } from "@/components/StatusBarProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { Button } from "@/components/ui/button";
import { ServerContext, useServerPolling, type ServerState } from "@/hooks/useServer";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/utils/cn";
import { readLocalValue } from "@/utils/storage";

// Set VITE_GITHUB_URL to your repository before publishing.
const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || "https://github.com/";

function ServerStatus({ server }: { server: ServerState }) {
  const [tone, label] = {
    online: ["bg-ok", "Server online"],
    offline: ["bg-bad", "Server offline"],
    checking: ["bg-warn", "Checking server"],
  }[server.status] as [string, string];
  return (
    <span role="status" className="inline-flex items-center gap-2 text-xs text-muted">
      <span aria-hidden className={cn("size-2 rounded-full", tone)} />
      {label}
    </span>
  );
}

function breadcrumbs(pathname: string): { label: string; to?: string }[] {
  if (pathname.startsWith("/endpoints/")) {
    return [{ label: "Mock Endpoints", to: "/endpoints" }, { label: pathname.endsWith("/new") ? "New endpoint" : "Edit endpoint" }];
  }
  if (pathname.startsWith("/webhooks/endpoints/")) {
    const label = pathname.endsWith("/new") ? "New webhook" : pathname.endsWith("/edit") ? "Edit webhook" : "Webhook details";
    return [{ label: "Webhook Endpoints", to: "/webhooks/endpoints" }, { label }];
  }
  const nested: [RegExp, string, string, string][] = [
    [/^\/chaos\/rules\/new$/, "Chaos Rules", "/chaos/rules", "New rule"],
    [/^\/chaos\/rules\/\d+\/edit$/, "Chaos Rules", "/chaos/rules", "Edit rule"],
    [/^\/traffic\/sessions\/\d+$/, "Traffic Recorder", "/traffic", "Session"],
    [/^\/openapi\/\d+$/, "OpenAPI Import", "/openapi", "API explorer"],
    [/^\/environments\/new$/, "Environments", "/environments", "New environment"],
    [/^\/environments\/\d+$/, "Environments", "/environments", "Edit environment"],
  ];
  const match = nested.find(([pattern]) => pattern.test(pathname));
  if (match) return [{ label: match[1], to: match[2] }, { label: match[3] }];
  const items = NAV_GROUPS.flatMap((g) => g.items);
  return [{ label: items.find((n) => n.to === pathname)?.label ?? "Not found" }];
}

export function AppLayout() {
  const server = useServerPolling();
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const workspace = readLocalValue("mockbox.workspace") || "Local Workspace";

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ServerContext.Provider value={server}>
    <ToastProvider>
    <StatusBarProvider>
      <div className="min-h-dvh md:pl-56">
        {menuOpen && <div aria-hidden className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setMenuOpen(false)} />}
        <aside className={cn("fixed inset-y-0 left-0 z-30 w-56 flex-col border-r border-line bg-panel md:flex", menuOpen ? "flex" : "hidden")}>
          <div className="flex h-12 items-center justify-between border-b border-line px-4">
            <Link to="/" className="flex items-center gap-2 text-[15px] font-semibold">
              <img src="/favicon.svg" alt="" className="size-6" /> MockBox
            </Link>
            <Button size="icon" variant="ghost" className="md:hidden" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X className="size-4" />
            </Button>
          </div>
          <SidebarNav />
          <div className="space-y-2 border-t border-line p-4 text-xs text-muted">
            <ServerStatus server={server} />
            <div>Version {server.health?.version ?? "unknown"}</div>
            <a className="inline-flex items-center gap-1.5 hover:text-fg" href={GITHUB_URL} target="_blank" rel="noreferrer">
              <FolderGit2 className="size-3.5" /> GitHub repository
            </a>
          </div>
        </aside>

        <header className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center gap-x-2 border-b border-line bg-bg px-3 sm:px-5">
          <Button size="icon" variant="ghost" className="md:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Menu className="size-4" />
          </Button>
          <nav aria-label="Breadcrumb" className="flex h-12 min-w-0 flex-1 items-center">
            <ol className="flex min-w-0 items-center gap-2">
              <li className="hidden truncate text-muted xl:block" title="Current workspace">{workspace}</li>
              {breadcrumbs(pathname).map((c, i) => (
                <li key={c.label} className={cn("min-w-0 items-center gap-2", c.to ? "hidden sm:flex" : "flex")}>
                  <span aria-hidden className={cn("text-line-strong", i === 0 ? "hidden xl:inline" : "hidden sm:inline")}>/</span>
                  {c.to ? <Link className="text-muted hover:text-fg" to={c.to}>{c.label}</Link> : <span aria-current="page" className="truncate">{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
          {/* Below the main row on narrow screens, so nothing is squeezed. */}
          <div className="order-last flex w-full flex-wrap items-center gap-2 pb-2 lg:order-none lg:w-auto lg:pb-0">
            <Indicators />
            <EnvironmentSelector />
          </div>
          <Button size="sm" onClick={() => setSearchOpen(true)} aria-label="Search">
            <Search className="size-3.5" /> <span className="hidden sm:inline">Search</span>
            <kbd className="hidden font-mono text-[10px] text-muted xl:inline">Ctrl K</kbd>
          </Button>
          <QuickCreate />
          <ActivityButton />
          <SettingsLink />
          <Button size="icon" variant="ghost" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
          <span className="hidden 2xl:inline"><ServerStatus server={server} /></span>
        </header>

        <main className="mx-auto max-w-7xl p-3 sm:p-5">
          <Outlet />
        </main>
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </StatusBarProvider>
    </ToastProvider>
    </ServerContext.Provider>
  );
}
