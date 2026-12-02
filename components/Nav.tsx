"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "./Icon";
import { ASK, deskOf, DESKS, firstPage, isActive, isSetup, listed, PHONE_TABS, type DeskId } from "./navItems";

const MORE = { href: "/more", label: "More", icon: "more" as IconName, mobile: true };

/** The two working desks start open; System, Data, QA and Usage open when you are on one of their pages. */
const OPEN_BY_DEFAULT: Record<DeskId, boolean> = { daily: true, career: true, build: true, system: false, data: false, qa: false, usage: false };

/**
 * The sidebar (MacBook and iPad): the desks, each under its own colored label. A desk's
 * label folds it away; the desk you are in is always open on arrival.
 */
export function SideNav() {
  const path = usePathname();
  const here = deskOf(path)?.id ?? null;
  // Your click wins on the page where you made it; a new page starts from the defaults.
  const [choice, setChoice] = useState<{ path: string; open: Partial<Record<DeskId, boolean>> }>({ path, open: {} });
  const chosen = choice.path === path ? choice.open : {};
  return (
    <nav aria-label="Main" className="-mr-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
      <Link
        href={ASK.href}
        aria-current={isActive(path, ASK.href) ? "page" : undefined}
        className={`flex min-h-10 items-center gap-2.5 rounded-md border px-2.5 text-[0.875rem] font-medium transition-colors ${
          isActive(path, ASK.href) ? "border-brand-border bg-brand-soft text-ink" : "border-line text-ink-2 hover:bg-surface-2 hover:text-ink"
        }`}
      >
        <Icon name={ASK.icon} size={16} className="text-brand" />
        <span className="truncate">{ASK.label}</span>
      </Link>
      {DESKS.map((desk) => {
        const open = chosen[desk.id] ?? (OPEN_BY_DEFAULT[desk.id] || here === desk.id);
        const id = `nav-${desk.id}`;
        return (
          <section key={desk.id} aria-label={desk.label} style={{ ["--desk" as string]: desk.color }}>
            <div className="flex items-center rounded-md hover:bg-surface-2">
              {/* The desk's name opens its first page (owner's rule, 29 Nov 2026); the chevron folds it. */}
              <Link href={firstPage(desk).href} title={`${desk.job}: open ${firstPage(desk).label}`} className="flex min-h-9 flex-1 items-center gap-2 px-2">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--desk)]" />
                <span className="eyebrow flex-1 text-[color:color-mix(in_oklab,var(--desk)_70%,var(--ink))]">{desk.label}</span>
              </Link>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                aria-label={`${open ? "Fold" : "Open"} ${desk.label}`}
                onClick={() => setChoice({ path, open: { ...chosen, [desk.id]: !open } })}
                className="flex min-h-9 min-w-9 items-center justify-center rounded-md"
              >
                <Icon name="chevron" size={14} className={`text-ink-3 transition-transform ${open ? "" : "-rotate-90"}`} />
              </button>
            </div>
            {open && (
              <div id={id} className="mt-0.5 flex flex-col gap-0.5 border-l-2 border-[color:color-mix(in_oklab,var(--desk)_35%,transparent)] pl-1.5 ml-[0.8rem]">
                {listed(desk).map((item) => {
                  const active = isActive(path, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-w-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[0.875rem] font-medium transition-colors ${
                        active
                          ? "bg-[color:color-mix(in_oklab,var(--desk)_16%,var(--surface))] text-ink shadow-[inset_3px_0_0_var(--desk)] [&>svg]:text-[var(--desk)]"
                          : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                      }`}
                    >
                      <Icon name={item.icon} size={16} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}

/** The phone's tab bar: Today, Career, Build and More. Each opens its desk's first page; the lit tab wears its desk's color. */
export function TabBar() {
  const path = usePathname();
  const here = deskOf(path);
  // A Setup page belongs to More on a phone (owner's rule, 29 Nov 2026).
  const onSetup = here !== null && listed(here).some((i) => isSetup(i) && isActive(path, i.href));
  const onTab = here !== null && !onSetup && PHONE_TABS.some((t) => t.desk === here.id);
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface/95 backdrop-blur md:hidden">
      {[...PHONE_TABS, MORE].map((item) => {
        const isMore = item === MORE;
        // A desk's tab lights on every page of that desk; More on anything the bar has no tab for.
        const active = isMore ? path === "/more" || !onTab : onTab && here?.id === (item as (typeof PHONE_TABS)[number]).desk;
        const color = isMore ? (here?.color ?? "var(--ink)") : (DESKS.find((d) => d.id === (item as (typeof PHONE_TABS)[number]).desk)?.color ?? "var(--ink)");
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            style={active ? { color: `color-mix(in oklab, ${color} 75%, var(--ink))` } : undefined}
            className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium ${active ? "" : "text-ink-3"}`}
          >
            <Icon name={item.icon} size={21} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Which desk this page is in: a thin stripe in the desk's color and its name, at the top of every page. */
export function DeskStripe() {
  const desk = deskOf(usePathname());
  if (!desk) return null;
  return (
    <div className="mb-4 flex items-center gap-2" style={{ ["--desk" as string]: desk.color }}>
      <span aria-hidden className="h-1 w-8 rounded-full bg-[var(--desk)]" />
      <span className="eyebrow text-[color:color-mix(in_oklab,var(--desk)_70%,var(--ink))]">{desk.label}</span>
      <span aria-hidden className="h-px flex-1 bg-[color:color-mix(in_oklab,var(--desk)_30%,transparent)]" />
    </div>
  );
}

/**
 * The pages inside the desk you are in, as a row of tabs at the top of each page on a phone (the
 * sidebar does it on a laptop). The page you are on wears the desk's color (owner's rule, 29 Nov 2026).
 */
export function DeskNav() {
  const path = usePathname();
  const desk = deskOf(path);
  if (!desk) return null;
  // Setup is reached from More on a phone, so it is not in the row (owner's rule, 29 Nov 2026).
  const pages = listed(desk).filter((i) => !isSetup(i));
  if (pages.length < 2 || pages.every((i) => !isActive(path, i.href))) return null;
  return (
    <nav aria-label={desk.label} className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 md:hidden" style={{ ["--desk" as string]: desk.color }}>
      {pages.map((j) => {
        const on = isActive(path, j.href);
        return (
          <Link
            key={j.href}
            href={j.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
              on
                ? "border-[var(--desk)] bg-[color:color-mix(in_oklab,var(--desk)_18%,var(--surface))] text-ink [&>svg]:text-[var(--desk)]"
                : "border-line bg-surface text-ink-2"
            }`}
          >
            <Icon name={j.icon} size={15} />
            {j.label}
          </Link>
        );
      })}
    </nav>
  );
}
