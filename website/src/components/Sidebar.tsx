"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { NavCategory } from "@/lib/content";

export default function Sidebar({ nav, onNavigate }: { nav: NavCategory[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  return (
    <nav aria-label="Topics" className="flex-1 overflow-y-auto px-2 py-3 text-sm">
      {nav.map((cat) => {
        const isActive = pathname.startsWith(`/docs/${cat.slug}/`) || pathname === `/docs/${cat.slug}`;
        const open = toggled[cat.slug] ?? isActive;
        const listId = `cat-${cat.slug}`;
        return (
          <div key={cat.slug} className="mb-0.5">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setToggled((t) => ({ ...t, [cat.slug]: !open }))}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left font-medium transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-900 ${
                isActive ? "text-neutral-900 dark:text-white" : "text-neutral-700 dark:text-neutral-300"
              }`}
            >
              <span>{cat.title}</span>
              <ChevronRight
                className={`size-4 shrink-0 text-neutral-400 transition-transform duration-300 ${open ? "rotate-90" : ""}`}
              />
            </button>
            <div
              id={listId}
              inert={!open}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <ul className="overflow-hidden border-l border-neutral-200 pl-2 ml-3 dark:border-neutral-800">
                {cat.docs.map((d, i) => {
                  const href = `/docs/${d.slug}`;
                  const active = pathname === href;
                  const showGroup = d.group && d.group !== cat.docs[i - 1]?.group;
                  return (
                    <li key={d.slug}>
                      {showGroup && (
                        <p className="mt-3 mb-1 px-2.5 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                          {d.group}
                        </p>
                      )}
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={`block rounded-md px-2.5 py-1.5 transition-colors ${
                          active
                            ? "bg-accent/10 font-medium text-accent dark:bg-accent/20 dark:text-accent-soft"
                            : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white"
                        }`}
                      >
                        {d.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
