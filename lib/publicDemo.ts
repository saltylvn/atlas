import "server-only";
import { DEMO_READ_ONLY, publicDemo } from "@/lib/env";

// The public demo's guard for server actions (ATLAS_PUBLIC_DEMO, docs/DEPLOY.md). Every exported
// action in app/actions/ starts with `if (publicDemo()) return demoRefusal();` (test/publicDemo.test.ts
// checks that none is missed), so the demo's fictional data cannot be changed by anyone.

export { publicDemo };

/** The ActionResult a refused action returns on the public demo. */
export function demoRefusal(): { ok: false; error: string } {
  return { ok: false, error: DEMO_READ_ONLY };
}
