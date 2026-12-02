// "Your reachable market" (owner's request, 30 Nov 2026): how many of this week's postings are
// still open to you after each of your settings, what each step removes and why, and which one
// costs the most. It decides nothing itself; every step is an existing rule:
//   stage   levelCut   (west.ts, the level rule: seniority, years, internships, far-above pay)
//   roles   roleFor    (careerAgent.ts, your target roles)
//   rules   judge      (fitRules.ts, your Never and Must have items)
//   pay     topReaches (payRule.ts, the top of the stated range reaches your target)
// Postings that state no pay are counted on their own line and never fail the pay step.
// Pure: rows in, a funnel out. No I/O.

import { roleFor } from "./careerAgent";
import { judge, type FitRulesT } from "./fitRules";
import { STAGE_LABEL, type CareerStage } from "./levelPolicy";
import { topReaches } from "./payRule";
import type { TargetRole } from "./targetRoles";
import { ACTIVE_DAYS, isActive, type TechPosting } from "./techMarket";
import type { LocalDate } from "./types";
import { levelCut, type LevelCut } from "./west";

/** Postings seen in the last 7 days: the same "this week" as the rest of the Market page. */
export const FUNNEL_DAYS = ACTIVE_DAYS;

export type FunnelStepId = "all" | "stage" | "roles" | "rules" | "pay";

export interface FunnelStep {
  id: FunnelStepId;
  label: string;
  /** Postings still open to you after this step. */
  left: number;
  /** Postings this step took out. */
  removed: number;
  /** What it removed and why, or null when it removed nothing (or for "all"). */
  why: string | null;
}

export interface ReachFunnel {
  steps: FunnelStep[];
  /** Postings that reached the pay step and state no pay: not counted as failing it. */
  noPayStated: number;
  /** A pay target is set: only then does the pay row split into "reach it" and "state no pay" (with none, its left includes them). */
  hasTarget: boolean;
  /** The step (other than "all") that removed the most; ties go to the earlier one; null when nothing was removed. */
  biggest: FunnelStepId | null;
  /** The first step that left nothing, or null (also null when the week has no postings at all, and never "pay" while some state no pay). */
  emptiedAt: FunnelStepId | null;
}

export interface ReachFunnelInput {
  postings: readonly TechPosting[];
  today: LocalDate;
  stage: CareerStage;
  maxYears: number;
  /** Your pay target, a year; 0 means none. */
  target: number;
  roles: readonly TargetRole[];
  rules: FitRulesT;
  /** The tab's scope, e.g. "Utah" or "U.S.": the first step then reads "All {scope} postings this week". */
  scope?: string;
}

const STAGE_WHY: Record<Exclude<LevelCut, "ok">, (n: number) => string> = {
  senior: (n) => `${n} senior or above`,
  years: (n) => `${n} asking for more years than your limit`,
  pay: (n) => `${n} paying far above your level`,
  intern: (n) => `${n} internships`,
};

/** The commonest key and how often it occurred; the first seen wins a tie. */
function commonest(keys: readonly string[]): { key: string; n: number } | null {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  let best: { key: string; n: number } | null = null;
  for (const [key, n] of counts) if (!best || n > best.n) best = { key, n };
  return best;
}

/** The reasons that hid a posting: Never and Must have. "Prefer to avoid" and "listed as an option" only lower a score. */
const hides = (reason: string): boolean => /\((Never|Must have)\)$/.test(reason) && !reason.includes("listed as an option");

export function reachFunnel(input: ReachFunnelInput): ReachFunnel {
  const { today, stage, maxYears, target, rules } = input;
  const roles = [...input.roles];
  const all = input.postings.filter((p) => isActive(p, today));

  // Stage: what levelCut says, counted by reason.
  const cuts = all.map((p) => ({ p, cut: levelCut(p, maxYears, target, stage) }));
  const atStage = cuts.filter((c) => c.cut === "ok").map((c) => c.p);
  const stageTop = commonest(cuts.flatMap((c) => (c.cut === "ok" ? [] : [c.cut])));

  // Roles: a posting whose title none of your target roles claims.
  const inRoles = atStage.filter((p) => roleFor(p.title, roles) !== null);

  // Fit rules: hidden by a Never or a Must have, counted by the reason that hid it.
  const judged = inRoles.map((p) => ({ p, j: judge(p.fitFacts, rules, { title: p.title, company: p.company, skills: p.skills }) }));
  const passing = judged.filter((x) => !x.j.hidden).map((x) => x.p);
  const rulesTop = commonest(judged.flatMap((x) => (x.j.hidden ? [x.j.reasons.find(hides) ?? "a fit rule"] : [])));

  // Pay: only postings that state pay can fail it.
  const stated = passing.filter((p) => p.payMax !== null);
  const noPayStated = passing.length - stated.length;
  const reaching = target > 0 ? stated.filter((p) => topReaches(p.payMax, target)) : stated;
  const payRemoved = target > 0 ? stated.length - reaching.length : 0;
  const payLeft = target > 0 ? reaching.length : passing.length;

  const step = (id: FunnelStepId, label: string, before: number, left: number, why: string | null): FunnelStep => ({ id, label, left, removed: before - left, why: before - left > 0 ? why : null });
  const steps: FunnelStep[] = [
    { id: "all", label: input.scope ? `All ${input.scope} postings this week` : "All postings this week", left: all.length, removed: 0, why: null },
    step("stage", `At your stage (${STAGE_LABEL[stage]})`, all.length, atStage.length, stageTop ? STAGE_WHY[stageTop.key as Exclude<LevelCut, "ok">](stageTop.n) : null),
    step("roles", "In your target roles", atStage.length, inRoles.length, `${atStage.length - inRoles.length} in none of your target roles`),
    step("rules", "Pass your fit rules", inRoles.length, passing.length, rulesTop ? `${rulesTop.n} by ${rulesTop.key}` : null),
    { id: "pay", label: "Reach your pay target", left: payLeft, removed: payRemoved, why: target > 0 ? (payRemoved > 0 ? `${payRemoved} state pay that tops out below your target` : null) : "No pay target is set, so this step removes nothing" },
  ];

  const later = steps.slice(1);
  const most = Math.max(0, ...later.map((s) => s.removed));
  const biggest = most > 0 ? (later.find((s) => s.removed === most)?.id ?? null) : null;
  // The pay step is not "nothing left" while postings that state no pay are still open to you.
  const emptiedAt = all.length === 0 ? null : (later.find((s) => s.left === 0 && (s.id !== "pay" || noPayStated === 0))?.id ?? null);
  return { steps, noPayStated, hasTarget: target > 0, biggest, emptiedAt };
}
