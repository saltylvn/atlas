"use client";

import { useFormStatus } from "react-dom";

// The sign-in button, pressed once (30 Nov 2026). After the first press Next points the page's
// router at the Supabase sign-in address while the browser leaves for it; a second press then sent
// its request there, which the security policy blocks (connect-src 'self') and logs as an error.
// Disabled while the first press is under way, so there is no second request.
export function GoogleSignInButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary w-full" disabled={pending} aria-busy={pending}>
      {pending ? "Opening Google…" : "Continue with Google"}
    </button>
  );
}
