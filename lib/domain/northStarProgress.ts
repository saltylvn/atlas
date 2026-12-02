// Overall growth on the Growth tab (owner's design, 29 Nov 2026): how close you are to the north
// star, a well-paid job as an early-career engineer in one of your target roles (lib/domain/northStar.ts).
//
//   readiness   the postings at your pay target in your roles that are open to your level, and how many of
//               their most asked skills you have
//   gaps        the skills those postings ask for most that you do not have yet: what to build next
//   pipeline    this month's applications to jobs at your pay target, and how far they got
//   habits      the optimization loop: weekly goals set and finished, your resumes' scores
//   next        one step, by rules, toward the offer
//
// Pure: records in, progress out. No I/O. No AI here (a weekly AI note is a later step).

import { parsePay, reachesTarget, roleFor } from "./careerAgent";
import { addDays, mondayOf } from "./dates";
import type { CareerStage } from "./levelPolicy";
import { levelCut } from "./west";
import { NORTH_STAR } from "./northStar";
import { topReaches } from "./payRule";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { Application, Goal, LocalDate } from "./types";

/** Postings seen this many days back count toward readiness. */
export const READINESS_DAYS = 30;
export const TOP_SKILLS = 8;
export const GAPS_SHOWN = 4;
/** Weeks of goals the habits look back on. */
export const HABIT_WEEKS = 4;

export interface NorthStarProgress {
  salary: number;
  readiness: {
    /** Postings in your roles, at your level, that state pay at or above the north star. */
    qualifying: number;
    /** At-level postings in your roles that state pay at all: the base the share rests on. */
    withPay: number;
    /** The qualifying postings' most asked skills, and whether you have each. */
    skills: { skill: string; share: number; yours: boolean }[];
    /** Share of those skills' weight you cover, 0 to 1. */
    coverage: number;
  };
  gaps: { skill: string; share: number }[];
  pipeline: { applied: number; replied: number; interviews: number; offers: number; unknownPay: number };
  habits: { weeks: { week: LocalDate; set: number; done: number }[]; resumeScore: number | null };
  next: string;
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;

export function northStarProgress(input: {
  postings: readonly TechPosting[];
  roles: TargetRole[];
  mySkills: readonly string[];
  maxYears: number;
  /** The career stage you target (Settings); unset reads as early career. */
  stage?: CareerStage;
  applications: readonly Application[];
  goals: readonly Goal[];
  /** Your resumes' scores (Resumes page), when there are any. */
  resumeScores: readonly number[];
  today: LocalDate;
}): NorthStarProgress {
  const salary = NORTH_STAR.salary;
  const mine = new Set(input.mySkills.map((s) => s.toLowerCase()));
  const from = addDays(input.today, -(READINESS_DAYS - 1));

  // Readiness: your roles, your level, pay stated.
  const atLevel = input.postings.filter((p) => p.lastSeen >= from && roleFor(p.title, input.roles) && levelCut(p, input.maxYears, 0, input.stage) === "ok");
  const withPay = atLevel.filter((p) => p.payMin !== null && p.payMax !== null);
  const qualifying = withPay.filter((p) => topReaches(p.payMax, salary));
  const asked = qualifying.filter((p) => p.skills.length > 0);
  const counts = new Map<string, number>();
  for (const p of asked) for (const s of new Set(p.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const skills = ranked.slice(0, TOP_SKILLS).map(([skill, n]) => ({ skill, share: asked.length ? n / asked.length : 0, yours: mine.has(skill.toLowerCase()) }));
  const weight = skills.reduce((s, x) => s + x.share, 0);
  const coverage = weight ? skills.filter((x) => x.yours).reduce((s, x) => s + x.share, 0) / weight : 0;
  const gaps = ranked
    .filter(([skill]) => !mine.has(skill.toLowerCase()))
    .slice(0, GAPS_SHOWN)
    .map(([skill, n]) => ({ skill, share: asked.length ? n / asked.length : 0 }));

  // Pipeline: this month's applications to jobs whose stated pay reaches the north star.
  const month = input.today.slice(0, 7);
  const thisMonth = input.applications.filter((a) => (a.appliedOn ?? "").slice(0, 7) === month);
  const pays = thisMonth.map((a) => ({ a, pay: parsePay(a.payText ?? "") }));
  // reachesTarget: the top of the base pay, hourly converted, and variable pay (OTE, commission) never counts.
  const reaching = pays.filter((x) => reachesTarget(x.pay, salary)).map((x) => x.a);
  const pipeline = {
    applied: reaching.length,
    replied: reaching.filter((a) => a.status === "replied" || a.status === "interview" || a.status === "offer").length,
    interviews: reaching.filter((a) => a.status === "interview" || a.status === "offer").length,
    offers: reaching.filter((a) => a.status === "offer").length,
    unknownPay: pays.filter((x) => !x.pay).length,
  };

  // Habits: weekly goals over the last weeks, and your resumes' average score.
  const thisWeek = mondayOf(input.today);
  const weeks = Array.from({ length: HABIT_WEEKS }, (_, i) => addDays(thisWeek, -7 * (HABIT_WEEKS - 1 - i))).map((week) => {
    const gs = input.goals.filter((g) => g.weekOf === week);
    return { week, set: gs.length, done: gs.filter((g) => g.done).length };
  });
  const resumeScore = input.resumeScores.length ? Math.round(input.resumeScores.reduce((s, x) => s + x, 0) / input.resumeScores.length) : null;

  // One next step, by rules: the biggest gap first, then the pipeline, then the habit.
  const next =
    gaps[0] && gaps[0].share >= 0.2
      ? `Build proof of ${gaps[0].skill}: ${Math.round(gaps[0].share * 100)}% of the ${k(salary)}+ postings open to your level ask for it, and nothing of yours shows it yet.`
      : qualifying.length > 0 && pipeline.applied < 5
        ? `Apply to more ${k(salary)}+ roles: ${qualifying.length} are open to your level this month and you have applied to ${pipeline.applied}.`
        : weeks.at(-1)!.set === 0
          ? "Set this week's three goals on Plan, one of them a step toward the offer."
          : resumeScore !== null && resumeScore < 70
            ? `Raise your resumes' score (now ${resumeScore}): make the first change on Resumes.`
            : `Keep going: you cover ${Math.round(coverage * 100)}% of what ${k(salary)}+ postings at your level ask for.`;

  return { salary, readiness: { qualifying: qualifying.length, withPay: withPay.length, skills, coverage }, gaps, pipeline, habits: { weeks, resumeScore }, next };
}
