"use client";

import { PanelLeft, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { NavCategory } from "@/lib/content";
import { SITE } from "@/lib/site";
import LanguageSwitch from "./LanguageSwitch";
import Logo from "./Logo";
import SearchPalette from "./SearchPalette";
import Sidebar from "./Sidebar";
import ThemeToggle from "./ThemeToggle";
import { useIsMac } from "./prefs";

const DESKTOP = "(min-width: 1024px)";

function Brand() {
  return (
    <Link href="/" className="flex h-14 shrink-0 items-center gap-2.5 border-b border-neutral-200 px-4 font-semibold dark:border-neutral-800">
      <Logo className="size-6" />
      <span className="truncate">{SITE.shortName}</span>
    </Link>
  );
}

export default function DocsShell({ nav, children }: { nav: NavCategory[]; children: React.ReactNode }) {
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const isMac = useIsMac();

  const toggleSidebar = useCallback(() => {
    if (window.matchMedia(DESKTOP).matches) setDesktopOpen((o) => !o);
    else setDrawerOpen((o) => !o);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === "KeyK") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (mod && e.code === "KeyB") {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === "Escape") {
        setDrawerOpen(false);
      } else if (!typing && !mod && !e.altKey && e.code === "Slash") {
        e.preventDefault();
        if (e.shiftKey) toggleSidebar();
        else setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  return (
    <div className="flex min-h-screen">
      {/* desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className={`sticky top-0 hidden h-screen shrink-0 overflow-hidden border-r border-neutral-200 bg-neutral-50 transition-[width,visibility] duration-300 ease-in-out lg:block dark:border-neutral-800 dark:bg-neutral-950 ${
          desktopOpen ? "w-64" : "invisible w-0 border-r-0"
        }`}
      >
        <div className="flex h-full w-64 flex-col">
          <Brand />
          <Sidebar nav={nav} />
        </div>
      </aside>

      {/* mobile drawer */}
      <div className={`fixed inset-0 z-40 lg:hidden ${drawerOpen ? "" : "pointer-events-none"}`}>
        <div
          aria-hidden
          onClick={() => setDrawerOpen(false)}
          className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ${drawerOpen ? "opacity-100" : "opacity-0"}`}
        />
        <aside
          aria-label="Sidebar"
          inert={!drawerOpen}
          className={`absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-white shadow-xl transition-transform duration-300 ease-in-out dark:bg-neutral-950 ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="relative">
            <Brand />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute top-3 right-3 rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <X className="size-4" />
            </button>
          </div>
          <Sidebar nav={nav} onNavigate={() => setDrawerOpen(false)} />
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-neutral-200 bg-white/80 px-3 backdrop-blur sm:px-4 dark:border-neutral-800 dark:bg-neutral-950/80">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
            title={`Toggle sidebar (${isMac ? "⌘" : "Ctrl"} B)`}
            className="rounded-md p-2 text-neutral-600 transition-colors hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <PanelLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-9 w-full max-w-xs min-w-0 items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-500 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 truncate text-left">Search topics…</span>
            <kbd className="hidden rounded border border-neutral-300 px-1.5 py-0.5 font-mono text-[11px] sm:inline dark:border-neutral-700">
              {isMac ? "⌘" : "Ctrl"} K
            </kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitch compact />
            <ThemeToggle />
          </div>
        </header>
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      <SearchPalette nav={nav} open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
