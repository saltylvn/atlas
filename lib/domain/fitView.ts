// One way every list applies your fit rules (lib/domain/fitRules.ts): Good fits, the brief, the
// Top 10 and Market call this, so a job is hidden or tagged the same everywhere. Pure.

import { judge, type FitFacts, type FitJudgement, type FitRulesT } from "./fitRules";

export type Fitted<T> = T & { fit: FitJudgement };

/** Each item judged, split into shown and hidden, order kept. */
export function applyFit<T>(
  items: readonly T[],
  factsOf: (t: T) => FitFacts | null | undefined,
  jobOf: (t: T) => { title: string; company: string; skills: readonly string[] },
  rules: FitRulesT,
): { shown: Fitted<T>[]; hidden: Fitted<T>[] } {
  const shown: Fitted<T>[] = [];
  const hidden: Fitted<T>[] = [];
  for (const t of items) {
    const fit = judge(factsOf(t), rules, jobOf(t));
    (fit.hidden ? hidden : shown).push({ ...t, fit });
  }
  return { shown, hidden };
}

/** A job match or Market posting as `applyFit` reads it. */
export const factsOfJob = (j: { fitFacts?: FitFacts | null }) => j.fitFacts;
export const jobOfJob = (j: { title: string; company: string; skills?: readonly string[] }) => ({ title: j.title, company: j.company, skills: j.skills ?? [] });
