// "The skills you have": one list for every gap, coverage and odds figure. Pure.
//
// A skill counts when you ticked it in Settings, a resume names it, or a GitHub project
// shows it (the evidence lib/domain/portfolio.ts builds). Every market-insight screen uses
// this list, so a gap on one tab is a gap on all of them.

import type { SkillEvidence } from "./portfolio";

/** Display names of every skill with any evidence, one per skill whatever the casing, A to Z. */
export function skillsYouHave(evidence: ReadonlyMap<string, SkillEvidence>): string[] {
  const names = new Map<string, string>();
  for (const e of evidence.values()) {
    if (!e.ticked && !e.resume && e.projects.length === 0) continue;
    const key = e.skill.toLowerCase();
    if (!names.has(key)) names.set(key, e.skill);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** The answer a page or agent passes down. */
export interface MySkills {
  /** Every skill you can point to: the list gaps and coverage are measured against. */
  have: string[];
  evidence: Map<string, SkillEvidence>;
  /** Only what you ticked in Settings. */
  ticked: string[];
}
