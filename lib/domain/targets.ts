// "Your targets" (owner's request, 30 Nov 2026): what every job list is filtered by, in one place,
// so Apply and Market can say it in a line instead of leaving you to guess why a job is missing.
// It only reads the settings the other rules already read (levelPolicy, payPrefs, fitRules); it
// decides nothing itself. Pure; no I/O.

import { FIT_AREAS, fitRulesOf } from "./fitRules";
import { maxYearsOf, STAGE_LABEL, stageOf, stageYears, type CareerStage } from "./levelPolicy";
import { payPrefs } from "./searchProfile";
import type { Settings } from "./types";

export interface Targets {
  stage: CareerStage;
  stageLabel: string;
  /** The most years a posting may ask for, or null at the senior stage (no limit). */
  years: number | null;
  /** Pay target, a year (0 = none). */
  target: number;
  roles: string[];
  rules: {
    /** Item names in area order, then in the order the rules list them. */
    never: string[];
    must: string[];
    /** Counts only: the names are on the fit rules card. */
    prefer: number;
    avoid: number;
  };
}

export function targetsOf(settings: Settings, roles: readonly { name: string }[]): Targets {
  const stage = stageOf(settings);
  const rules = fitRulesOf(settings);
  const names = (level: string): string[] => FIT_AREAS.flatMap((area) => Object.entries(rules[area] ?? {}).filter(([, l]) => l === level).map(([name]) => name));
  return {
    stage,
    stageLabel: STAGE_LABEL[stage],
    years: stageYears(stage, maxYearsOf(settings)),
    target: payPrefs(settings).targetSalary,
    roles: roles.map((r) => r.name),
    rules: { never: names("never"), must: names("must"), prefer: names("prefer").length, avoid: names("avoid").length },
  };
}
