"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Menu, PanelLeftClose, PanelLeftOpen, Plus, Search, X } from "lucide-react";
import { currentNavLink, navMatches, visibleCreateLinks, visibleNav } from "@/components/studio/nav";
import type { PermissionSubject } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils/cn";

const SIDEBAR_KEY = "studio-sidebar";

const SIDEBAR_EVENT = "studio-sidebar-change";

function readSidebarCollapsed() {
  return window.localStorage.getItem(SIDEBAR_KEY) === "collapsed";
}

function subscribeSidebar(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(SIDEBAR_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(SIDEBAR_EVENT, onStoreChange);
  };
}

function subscribeNarrow(onStoreChange: () => void) {
  const query = window.matchMedia("(min-width: 1024px)");
  query.addEventListener("change", onStoreChange);
  return () => query.removeEventListener("change", onStoreChange);
}

function getNarrowSnapshot() {
  return !window.matchMedia("(min-width: 1024px)").matches;
}

function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="currentColor" />
      <path d="M7 20V12L14 7L21 12V20" stroke="#c9a96a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M11 20V16H17V20" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

const iconButton =
  "grid h-9 w-9 shrink-0 place-items-center rounded-studio-control border border-studio-line bg-white text-studio-ink-soft transition-colors hover:bg-studio-hover hover:text-studio-ink";

export function StudioShell({
  access,
  roleName,
  email,
  children,
}: {
  /** What the signed-in user may open; filters the sidebar and Create menu. */
  access: PermissionSubject;
  /** Their Studio role ("Owner", "Customer Support"…), shown under the email. */
  roleName: string;
  email: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rail = useSyncExternalStore(subscribeSidebar, readSidebarCollapsed, () => false);
  const narrow = useSyncExternalStore(subscribeNarrow, getNarrowSnapshot, () => false);
  const [navQuery, setNavQuery] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [pathSeen, setPathSeen] = useState(pathname);
  const [activeHit, setActiveHit] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const createRef = useRef<HTMLDivElement>(null);
  const closeDrawerRef = useRef<HTMLButtonElement>(null);

  if (pathname !== pathSeen) {
    setPathSeen(pathname);
    setOpen(false);
    setNavOpen(false);
    setCreateOpen(false);
    setNavQuery("");
    setActiveHit(0);
  }

  // The console owns the viewport; stop the document behind it from scrolling.
  useEffect(() => {
    const html = document.documentElement;
    const { body } = document;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  useEffect(() => {
    if (open) closeDrawerRef.current?.focus();
  }, [open]);

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
      setNavOpen(false);
      setCreateOpen(false);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setNavOpen(true);
      searchRef.current?.focus();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    function onPointer(event: MouseEvent) {
      if (createRef.current && !createRef.current.contains(event.target as Node)) setCreateOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [createOpen]);

  function toggleRail() {
    window.localStorage.setItem(SIDEBAR_KEY, rail ? "open" : "collapsed");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  }

  const groups = visibleNav(access);
  const links = groups.flatMap((group) => group.links.map((link) => ({ ...link, group: group.label })));
  const current = currentNavLink(pathname, groups);
  const initial = (email.trim()[0] || "A").toUpperCase();
  const createLinks = visibleCreateLinks(access);
  const collapsed = rail && !narrow;

  const term = navQuery.trim().toLowerCase();
  const navHits = !term
    ? links.slice(0, 8)
    : links.filter(
        (link) =>
          link.label.toLowerCase().includes(term) ||
          link.group.toLowerCase().includes(term) ||
          link.href.toLowerCase().includes(term),
      );

  function goTo(href: string) {
    setNavOpen(false);
    setNavQuery("");
    setActiveHit(0);
    router.push(href);
  }

  const isSubPage = current && pathname !== current.href;

  return (
    <div className="studio-console fixed inset-0 z-10 flex overflow-clip">
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-[#171717]/40 backdrop-blur-[2px] lg:hidden"
          aria-label="Close the menu"
          tabIndex={-1}
          onClick={() => setOpen(false)}
        />
      ) : null}

      {/* ---------------------------------------------------------------- Sidebar */}
      <aside
        inert={narrow && !open ? true : undefined}
        aria-label="Admin navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[17rem] max-w-[85vw] flex-col border-r border-studio-line bg-white transition-[width,transform] duration-200 lg:max-w-none",
          open ? "translate-x-0 shadow-studio-pop" : "-translate-x-full lg:translate-x-0",
          collapsed ? "lg:w-16" : "lg:w-[15.5rem]",
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center gap-2.5 px-4", collapsed && "lg:justify-center lg:px-0")}>
          <Link href="/studio" className="flex min-w-0 items-center gap-2.5" aria-label="Admin overview">
            <Mark className="h-8 w-8 shrink-0 text-studio-ink" />
            <span className={cn("min-w-0", collapsed && "lg:sr-only")}>
              <span className="block text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-studio-muted">
                Listing management
              </span>
              <span className="mt-0.5 block text-[0.9375rem] font-[650] leading-none tracking-[-0.02em] text-studio-ink">
                Admin console
              </span>
            </span>
          </Link>
          <button
            ref={closeDrawerRef}
            type="button"
            className={cn(iconButton, "ml-auto h-8 w-8 lg:hidden")}
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin console" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((group) => (
            <div key={group.id} className="pt-4 first:pt-1">
              <p
                className={cn(
                  "px-2 pb-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-subtle",
                  collapsed && "lg:sr-only",
                )}
              >
                {group.label}
              </p>
              {collapsed ? <div className="mx-2 mb-2 hidden h-px bg-studio-line lg:block" aria-hidden="true" /> : null}
              <ul className="space-y-0.5">
                {group.links.map((link) => {
                  const active = current?.href === link.href || (!current && navMatches(pathname, link));
                  const Icon = link.icon;
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? link.label : undefined}
                        className={cn(
                          "group flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-small transition-colors",
                          active
                            ? "bg-studio-accent-soft font-bold text-studio-ink"
                            : "text-[#555] hover:bg-studio-accent-soft hover:text-studio-ink",
                          collapsed && "lg:justify-center lg:px-0",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-studio-accent-dark" : "text-studio-subtle group-hover:text-studio-ink-soft",
                          )}
                          aria-hidden
                        />
                        <span className={cn("min-w-0 flex-1 truncate", collapsed && "lg:sr-only")}>{link.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-studio-line p-3">
          <div className={cn("flex items-center gap-2.5", collapsed && "lg:justify-center")}>
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-studio-ink text-caption font-semibold text-white"
              title={collapsed ? email : undefined}
            >
              {initial}
            </span>
            <span className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <span className="block truncate text-caption font-semibold text-studio-ink" title={email}>
                {email}
              </span>
              <span className="block truncate text-[0.6875rem] text-studio-muted" title={roleName}>
                {roleName}
              </span>
            </span>
            <button
              type="button"
              onClick={toggleRail}
              className={cn(iconButton, "hidden h-8 w-8 border-transparent lg:grid", collapsed && "lg:hidden")}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden />
            </button>
          </div>
          {collapsed ? (
            <button
              type="button"
              onClick={toggleRail}
              className={cn(iconButton, "mx-auto mt-2 hidden h-8 w-8 border-transparent lg:grid")}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </aside>

      {/* ------------------------------------------------------------ Main column */}
      <div
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-1 flex-col transition-[padding] duration-200",
          collapsed ? "lg:pl-16" : "lg:pl-[15.5rem]",
        )}
      >
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-2.5 border-b border-studio-line bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            className={cn(iconButton, "lg:hidden")}
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-small md:flex">
            {current ? (
              <>
                <span className="text-studio-muted">{current.group}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-studio-subtle" aria-hidden />
                {isSubPage ? (
                  <>
                    <Link href={current.href} className="truncate text-studio-muted hover:text-studio-ink">
                      {current.label}
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-studio-subtle" aria-hidden />
                    <span className="truncate font-semibold text-studio-ink">
                      {pathname.endsWith("/new") ? "New" : pathname.endsWith("/preview") ? "Preview" : "Edit"}
                    </span>
                  </>
                ) : (
                  <span className="truncate font-semibold text-studio-ink" aria-current="page">
                    {current.label}
                  </span>
                )}
              </>
            ) : null}
          </nav>

          {/* Command search */}
          <div className="relative min-w-0 flex-1 md:ml-4 md:max-w-sm lg:ml-auto">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle" aria-hidden />
            <input
              ref={searchRef}
              type="search"
              value={navQuery}
              onChange={(event) => {
                setNavQuery(event.target.value);
                setNavOpen(true);
                setActiveHit(0);
              }}
              onFocus={() => setNavOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setNavOpen(false), 120);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActiveHit((value) => Math.min(value + 1, Math.max(navHits.length - 1, 0)));
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveHit((value) => Math.max(value - 1, 0));
                  return;
                }
                if (event.key === "Enter" && navHits[activeHit]) {
                  event.preventDefault();
                  goTo(navHits[activeHit].href);
                }
              }}
              placeholder="Jump to…"
              aria-label="Search admin console"
              aria-autocomplete="list"
              aria-controls="studio-nav-results"
              aria-activedescendant={navOpen && navHits[activeHit] ? `studio-nav-hit-${activeHit}` : undefined}
              className="h-9 w-full rounded-studio-control border border-studio-line bg-studio-paper pl-9 pr-12 text-small text-studio-ink placeholder:text-studio-subtle focus:border-studio-accent-dark focus:bg-white focus:outline-none"
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-studio-line bg-white px-1.5 py-0.5 text-[0.65rem] font-semibold text-studio-subtle sm:inline">
              ⌘K
            </kbd>
            {navOpen && navHits.length > 0 ? (
              <ul
                id="studio-nav-results"
                role="listbox"
                className="absolute left-0 right-0 top-[calc(100%+0.4rem)] z-40 max-h-80 overflow-y-auto rounded-studio-card border border-studio-line bg-white p-1.5 shadow-studio-pop"
              >
                {navHits.map((link, index) => {
                  const Icon = link.icon;
                  const selected = index === activeHit;
                  return (
                    <li key={link.href} role="option" aria-selected={selected} id={`studio-nav-hit-${index}`}>
                      <button
                        type="button"
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-small",
                          selected ? "bg-studio-accent-soft" : "hover:bg-studio-hover",
                        )}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveHit(index)}
                        onClick={() => goTo(link.href)}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-studio-muted" aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-semibold text-studio-ink">{link.label}</span>
                        <span className="shrink-0 text-caption text-studio-subtle">{link.group}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {createLinks.length > 0 ? (
              <div className="relative" ref={createRef}>
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-studio-control border border-studio-ink bg-studio-ink px-2.5 text-caption font-semibold text-white hover:bg-black sm:px-3.5"
                  aria-expanded={createOpen}
                  aria-haspopup="menu"
                  aria-label="Create"
                  onClick={() => setCreateOpen((value) => !value)}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline">Create</span>
                  <ChevronDown className="hidden h-3.5 w-3.5 opacity-70 sm:block" aria-hidden />
                </button>
                {createOpen ? (
                  <ul
                    role="menu"
                    className="absolute right-0 top-[calc(100%+0.4rem)] z-40 min-w-[14rem] rounded-studio-card border border-studio-line bg-white p-1.5 shadow-studio-pop"
                  >
                    {createLinks.map((link) => (
                      <li key={link.href} role="none">
                        <Link
                          role="menuitem"
                          href={link.href}
                          className="block rounded-lg px-2.5 py-2 text-small font-medium text-studio-ink hover:bg-studio-accent-soft"
                          onClick={() => setCreateOpen(false)}
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <Link
              href="/"
              target="_blank"
              rel="noopener"
              className="hidden h-9 items-center gap-1.5 rounded-studio-control border border-studio-line bg-white px-3.5 text-caption font-semibold text-studio-ink hover:bg-studio-hover sm:inline-flex"
            >
              View site
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main id="main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-studio-paper">
          <div className="w-full px-4 pb-16 pt-4 sm:px-[34px] sm:pt-7">{children}</div>
        </main>
      </div>
    </div>
  );
}
