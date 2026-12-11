// Which of your target roles a job application is for, in Atlas Autofill's panel (owner's
// request, 25 Nov 2026). The role picks the resume Atlas attaches and frames the answers.
//
// Rules first, the model only when the rules cannot decide (lib/agents/extensionRole.ts):
//   1. the role you picked in the panel's Role list;
//   2. the role your Jobs you want gave this job;
//   3. the job title matched to your roles' titles (roleFor, the Scout's own rule);
//   4. the model's guess from the title and the posting, one of your roles or nothing;
//   5. your first role.
// The list is your top roles from Target Roles, read on every request, so it is never stale.
//
// Pure: no I/O.

import { roleFor } from "./careerAgent";
import type { TargetRole } from "./targetRoles";

export type RoleHow = "you" | "queue" | "title" | "ai" | "first";

export interface RolePick {
  name: string;
  how: RoleHow;
}

/** What the panel says under the Role list. */
export const ROLE_HOW: Record<RoleHow, string> = {
  you: "You picked it",
  queue: "From your jobs you want",
  title: "The job title matches it",
  ai: "Guessed by AI from the page",
  first: "Your first role: nothing on the page decided it",
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The role your list holds under this name, in its own spelling, or null. */
export function knownRole(name: string, roles: readonly TargetRole[]): string | null {
  if (!name.trim()) return null;
  return roles.find((r) => same(r.name, name))?.name ?? null;
}

/** Steps 1 to 3: the role the rules decide, or null when the model should be asked. */
export function roleByRules(input: { chosen?: string; queue?: readonly string[]; title: string }, roles: TargetRole[]): RolePick | null {
  const chosen = knownRole(input.chosen ?? "", roles);
  if (chosen) return { name: chosen, how: "you" };
  for (const q of input.queue ?? []) {
    const fromQueue = knownRole(q, roles);
    if (fromQueue) return { name: fromQueue, how: "queue" };
  }
  const byTitle = input.title.trim() ? roleFor(input.title, roles) : null;
  return byTitle ? { name: byTitle.name, how: "title" } : null;
}

/** Step 4's check: the model's answer counts only when it is one of your roles. */
export function acceptGuess(guess: string | null | undefined, roles: readonly TargetRole[]): RolePick | null {
  const name = knownRole(guess ?? "", roles);
  return name ? { name, how: "ai" } : null;
}

/** Step 5: your first role, or null when you have none. */
export function firstRole(roles: readonly TargetRole[]): RolePick | null {
  return roles[0] ? { name: roles[0].name, how: "first" } : null;
}
