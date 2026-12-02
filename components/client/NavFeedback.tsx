"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Instant feedback on every in-app link (owner's request, 25 Nov 2026): a tab, sub tab or link
// button shows as chosen the moment it is clicked, and a thin bar runs at the top, before the
// next page has loaded. Without it a slow page looked like a missed click, and invited more.
//
// One listener on the document (event delegation), so every tab row, chip and nav link in
// Atlas gets it without each one being rewritten. It only sets data attributes; the look is
// in globals.css ("Navigation feedback"). Cleared when the address changes, or after 15 s.

const GIVE_UP_MS = 15_000;
let timer: ReturnType<typeof setTimeout> | undefined;

function clear() {
  clearTimeout(timer);
  for (const el of document.querySelectorAll("[data-pending]")) {
    el.removeAttribute("data-pending");
    el.removeAttribute("aria-busy");
  }
  for (const el of document.querySelectorAll("[data-nav-pending]")) el.removeAttribute("data-nav-pending");
  delete document.body.dataset.navigating;
}

/** The link a click will navigate to inside Atlas, or null for anything the browser or another tab handles. */
function navigatingLink(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a[href]");
  if (!(a instanceof HTMLAnchorElement)) return null;
  if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
  const to = new URL(a.href, location.href);
  if (to.origin !== location.origin) return null;
  // Same page and query (a hash jump, or the page you are on): nothing will load.
  if (to.pathname === location.pathname && to.search === location.search) return null;
  return a;
}

export function NavFeedback() {
  const path = usePathname();
  const query = useSearchParams().toString();

  // The new address is showing: the click has landed.
  useEffect(() => clear(), [path, query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = navigatingLink(e);
      if (!a) return;
      clear();
      a.setAttribute("data-pending", "");
      a.setAttribute("aria-busy", "true");
      a.closest("nav, ul, ol")?.setAttribute("data-nav-pending", "");
      document.body.dataset.navigating = "";
      timer = setTimeout(clear, GIVE_UP_MS);
    };
    // Capture: runs before next/link's own handler, which stops the browser's navigation.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  return null;
}
