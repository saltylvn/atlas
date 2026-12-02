// Step 1 of the agent plan (23 Nov 2026): the Scout focuses on jobs Tyler can win.
// The live feed had 3 junior Software Engineer postings in 557, and 10 of 11 judged
// applications were rejected by a screen within days. So the Scout now:
//
//   levelFromYears  reads the level from the years a posting asks for, when its title states none
//                   (above your years limit is "upper": the limit is levelPolicy's, by stage)
//   boardCheck      knows how to ask a company's own job board whether a queued job is still open
//   kitScore        scores a queued job, with the reasons (the Top 10 ranks with it)
//
// Pure. The Scout and the Apply page call these; nothing here reads or writes anything.

import { yearsAsked } from "./requirements";
import { titleLevel, type TitleLevel } from "./careerAgent";
import { daysBetween } from "./dates";
import { levelOf } from "./outcomes";
import { clearable, levelFit, MAX_YEARS_DEFAULT, stageYears, type CareerStage, type LevelPosting, type LevelVerdict } from "./levelPolicy";
import type { Approval, JobMatch, LocalDate } from "./types";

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
// Still open?

/**
 * The public API address that answers whether a job page is still up, for the boards whose
 * job pages map to one: Greenhouse and Lever. Null for any other link (it is not checked).
 */
export function boardCheck(url: string): { board: "greenhouse" | "lever"; api: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const parts = u.pathname.split("/").filter(Boolean);
  if (/(^|\.)greenhouse\.io$/.test(u.hostname)) {
    // boards.greenhouse.io/{board}/jobs/{id} or job-boards.greenhouse.io/{board}/jobs/{id}
    const i = parts.indexOf("jobs");
    const board = i > 0 ? parts[i - 1] : null;
    const id = parts[i + 1] ?? u.searchParams.get("gh_jid");
    if (board && id && /^\d+$/.test(id)) return { board: "greenhouse", api: `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${id}` };
    return null;
  }
  if (u.hostname === "jobs.lever.co" && parts.length >= 2 && /^[0-9a-f-]{36}$/i.test(parts[1]!)) {
    return { board: "lever", api: `https://api.lever.co/v0/postings/${encodeURIComponent(parts[0]!)}/${parts[1]}` };
  }
  return null;
}

/** What one check means: a 404 or 410 says the job is gone; anything else is not proof, so it stays. */
export const closedBy = (status: number | null): boolean => status === 404 || status === 410;

// ---------------------------------------------------------------------------
// Queued jobs: level and score

export const TOP_N = 5;

export interface QueuedLevel {
  kitId: string;
  title: string;
  verdict: LevelVerdict;
  /** The sweep and its button clear it (levelPolicy `clearable`): a senior or level III+ title, or too many years, at your stage and at early career. */
  clearable: boolean;
}

/**
 * Each queued job against your level (lib/domain/levelPolicy.ts): its title, and the years its
 * kit says the posting asks for once the posting has been read.
 */
export function queueLevels(kits: readonly Approval[], matches: readonly JobMatch[], maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): QueuedLevel[] {
  const byId = new Map(matches.map((m) => [m.id, m]));
  return kits
    .filter((k) => k.kind === "application" && k.status === "pending")
    .map((k) => {
      const p = kitPosting(k, k.matchId ? byId.get(k.matchId) : undefined);
      return { kitId: k.id, title: k.title, verdict: levelFit(p, { stage, maxYears, target: 0 }), clearable: clearable(p, maxYears, stage) };
    });
}

/**
 * Queued jobs above your level, in two: the ones the sweep and the Clear button take out of the
 * queue, and the ones they leave (a mid-level title, pay far above your level, or what only your
 * current stage puts above): those stay out of the Top 10, and you reject them yourself.
 */
export function splitAbove(levels: readonly QueuedLevel[]): { clear: QueuedLevel[]; keep: QueuedLevel[] } {
  const above = levels.filter((l) => l.verdict.fit === "above");
  return { clear: above.filter((l) => l.clearable), keep: above.filter((l) => !l.clearable) };
}

/** A queued job as levelFit reads it: the match's title (else the kit's) and the kit's lines about the posting. */
const kitPosting = (k: Approval, m: JobMatch | undefined): LevelPosting => ({ title: m?.title ?? k.title, text: k.detail });
const kitVerdict = (k: Approval, m: JobMatch | undefined, maxYears: number, stage: CareerStage): LevelVerdict => levelFit(kitPosting(k, m), { stage, maxYears, target: 0 });

/**
 * One queued job's score and reasons, or null when it is not one to apply to (not a pending
 * application, or above your level). The Top 10 (lib/domain/topTen.ts) ranks with this too.
 */
export function kitScore(k: Approval, m: JobMatch | undefined, today: LocalDate, perfect: ReadonlySet<string> = new Set(), maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): { score: number; why: string[] } | null {
  if (k.kind !== "application" || k.status !== "pending") return null;
  // Above your level (a senior title, or more years asked than your limit): never one to apply to today.
  const verdict = kitVerdict(k, m, maxYears, stage);
  if (verdict.fit === "above") return null;
  const why: string[] = [];
  let score = m?.score ?? 0;
  if (k.matchId && perfect.has(k.matchId)) {
    score += 100;
    why.push("you marked it a Perfect fit");
  }
  const t = jobTerms(m?.title ?? k.title, verdict.years, verdict.fit === "check", m?.postedAt ?? null, today, stage);
  score += t.score;
  why.push(...t.why);
  if (m?.payText && /\$\s?\d/.test(m.payText)) why.push(m.payText);
  if (/^Referral: /m.test(k.detail)) why.push("you know someone there");
  const waited = daysBetween(k.createdAt.slice(0, 10), today);
  if (waited >= 5) why.push(`waiting ${waited} days`);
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
