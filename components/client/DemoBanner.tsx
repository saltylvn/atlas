"use client";

import { useSyncExternalStore } from "react";

const KEY = "atlas-demo-banner-dismissed";
const EVENT = "atlas-demo-banner";

function dismissed(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    // Storage blocked: the banner just stays.
    return false;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** The public demo's notice (ATLAS_PUBLIC_DEMO): every page says the data is fictional. Dismissed for this tab's session. */
export function DemoBanner() {
  // The server always renders it; the browser hides it once dismissed in this session.
  const hidden = useSyncExternalStore(subscribe, dismissed, () => false);
  if (hidden) return null;
  return (
    <div role="note" aria-label="Demo notice" className="flex items-center justify-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-sm text-ink-2" data-demo-banner>
      <p>
        <span className="font-medium text-ink">Demo with fictional data.</span> Nothing here is real, and nothing can be changed.
      </p>
      <button
        type="button"
        className="btn btn-ghost btn-sm min-h-11"
        aria-label="Dismiss the demo notice"
        onClick={() => {
          try {
            sessionStorage.setItem(KEY, "1");
          } catch {
            // Storage blocked: nothing to remember it in.
          }
          window.dispatchEvent(new Event(EVENT));
        }}
      >
        Dismiss
      </button>
    </div>
  );
}
