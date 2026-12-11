// Step 1 of the agent plan (23 Nov 2026): the Scout focuses on jobs Tyler can win.
// The live feed had 3 junior Software Engineer postings in 557, and 10 of 11 judged
// applications were rejected by a screen within days. So the Scout now:
//
//   levelFromYears  reads the level from the years a posting asks for, when its title states none
//                   (above your years limit is "upper": the limit is levelPolicy's, by stage)
//   wantedScore     scores a job you want, with the reasons (the Top 10 ranks with it)
//
// Pure. The Scout and the Apply page call these; nothing here reads or writes anything.

import { yearsAsked } from "./requirements";
import { titleLevel, type TitleLevel } from "./careerAgent";
import { daysBetween } from "./dates";
import { levelOf } from "./outcomes";
import { levelFit, MAX_YEARS_DEFAULT, stageYears, type CareerStage } from "./levelPolicy";
import type { JobMatch, LocalDate } from "./types";

/**
 * The level a posting reads as: its title's, or when the title states none, the years it asks
 * for (0-2 early, then mid up to your limit for the stage, above it upper). Null when neither says.
 */
export function levelFromYears(title: string, text: string, maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): TitleLevel {
  const fromTitle = titleLevel(title);
  if (fromTitle) return fromTitle;
  const years = text ? yearsAsked(text) : null;
  if (years === null) return null;
  const limit = stageYears(stage, maxYears);
  return limit !== null && years > limit ? "upper" : years <= 2 ? "early" : "mid";
}

/** True when a posting with no level in its title asks for more years than your limit: it is not one to apply to now. */
export const seniorByYears = (title: string, text: string, maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): boolean =>
  !titleLevel(title) && levelFit({ title, text }, { stage, maxYears, target: 0 }).cause === "years";

// ---------------------------------------------------------------------------
// Jobs you want: score

export const TOP_N = 5;

/**
 * One wanted job's score and reasons (a match you gave a 👍), or null when it is not one to
 * apply to (above your level). The Top 10 (lib/domain/topTen.ts) ranks with this too.
 */
export function wantedScore(m: JobMatch, today: LocalDate, perfect: ReadonlySet<string> = new Set(), maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): { score: number; why: string[] } | null {
  // Above your level (a senior title, or more years asked than your limit): never one to apply to today.
  const verdict = levelFit({ title: m.title, yearsMin: m.fitFacts?.years ?? null }, { stage, maxYears, target: 0 });
  if (verdict.fit === "above") return null;
  const why: string[] = [];
  let score = m.score;
  if (perfect.has(m.id)) {
    score += 100;
    why.push("you marked it a Perfect fit");
  }
  const t = jobTerms(m.title, verdict.years, verdict.fit === "check", m.postedAt, today, stage);
  score += t.score;
  why.push(...t.why);
  if (/\$\s?\d/.test(m.payText)) why.push(m.payText);
  const waited = daysBetween(m.createdAt.slice(0, 10), today);
  if (waited >= 5) why.push(`wanted ${waited} days ago`);
  return { score, why };
}

/** What a posting that states neither a level nor years loses against one that does. */
export const LEVEL_UNSTATED_PENALTY = 10;

/**
 * The level, years and freshness terms every job is scored by, queued or not: entry level +20
 * (at the entry and early stages), senior −40 (a title levelFit puts above your stage), years
 * known +10, level not stated −10, posted in the last 3 days +15, older than 3 weeks −15.
 */
export function jobTerms(title: string, years: number | null, checkYears: boolean, postedAt: string | null, today: LocalDate, stage: CareerStage = "early"): { score: number; why: string[] } {
  const why: string[] = [];
  let score = 0;
  const level = levelOf(title);
  if (level === "early" && (stage === "entry" || stage === "early")) {
    score += 20;
    why.push("entry level");
  } else if (level === "senior" && levelFit({ title }, { stage, maxYears: MAX_YEARS_DEFAULT, target: 0 }).fit === "above") score -= 40;
  // Years the posting asks for, once it has been read: within your limit ranks up; unknown says to check.
  if (years !== null) {
    score += 10;
    why.push(`asks for ${years} year${years === 1 ? "" : "s"}`);
  } else if (checkYears) {
    // The posting says neither a level nor years: kept, ranked under the ones that do (levelFit "check").
    score -= LEVEL_UNSTATED_PENALTY;
    why.push("level not stated");
  }
  const posted = postedAt ? postedAt.slice(0, 10) : null;
  if (posted) {
    const age = daysBetween(posted, today);
    if (age <= 3) {
      score += 15;
      why.push(`posted ${age === 0 ? "today" : `${age} day${age === 1 ? "" : "s"} ago`}`);
    } else if (age > 21) score -= 15;
  }
  return { score, why };
}
