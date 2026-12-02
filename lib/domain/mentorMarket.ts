// What the Career Mentor knows about the wider market (audit of 25 Nov 2026, PR 4).
//
// Before this, the Mentor saw only the Analyst's report on your target roles. It could not say
// whether your pay target is realistic at your level, where the jobs you can take are, or
// whether your role list misses titles the market uses. This reads the cleaned layer
// (tech_postings) the Market page reads, through the same level rule, and gives the Mentor:
//   a brief        this week's numbers, as text its model may quote
//   observations   the few of them worth acting on, in the Mentor's own shape
//
// "Open to you" follows your search: a Utah job, or a remote one open to people in the U.S.
// The Western U.S. figures are the Market page's own (westSnapshot), so the two never disagree.
//
// Not doing: no new table, no model call, no list of jobs to apply to (the Market page and the
// Apply tab are where jobs are picked). Pure: rows in, facts out. No I/O.

import { roleFor, wrongLevel } from "./careerAgent";
import { addDays, mondayOf } from "./dates";
import { judge, type FitRulesT } from "./fitRules";
import type { Observation } from "./mentor";
import { topReaches } from "./payRule";
import { thousands } from "./searchProfile";
import type { TargetRole } from "./targetRoles";
import { ACTIVE_DAYS, FAMILY_LABEL, familyOf, type Family, type TechPosting } from "./techMarket";
import type { LocalDate } from "./types";
import type { CareerStage } from "./levelPolicy";
import { levelCut, westSnapshot } from "./west";

/** Software and solutions roles are the goal, whatever the role list says; your roles' own kinds are added. */
export function goalFamilies(roles: readonly TargetRole[]): Set<Family> {
  const yours = roles.flatMap((r) => [r.name, ...r.titles].map(familyOf).filter((f): f is Family => f !== null));
  return new Set<Family>([...yours, "software", "solutions"]);
}

/** A Utah job, or a remote one open to people in the U.S. (worldwide roles that hire here included). */
export const openToYou = (p: Pick<TechPosting, "region" | "mode">): boolean => p.region === "utah" || (p.mode === "remote" && (p.region === "us" || p.region === "global"));

export interface BroadMarket {
  day: LocalDate;
  /** Your salary target, yearly U.S. dollars (0 when none is set). */
  target: number;
  maxYears: number;
  families: Family[];
  /** Active postings open to you, in your kinds of role, at your level. */
  atLevel: number;
  /** Postings otherwise at your level that your fit rules hide: not in any count here. */
  hiddenByRules?: number;
  withPay: number;
  /** The middle of their stated pay, or null when none states pay. */
  payMedian: number | null;
  /** How many state pay that reaches your target. */
  atTarget: number;
  /** How many one of your target roles matches by title, so the Scout can bring them to you. */
  matched: number;
  /** The commonest titles among the rest (two postings or more), most first. */
  unmatched: { title: string; n: number }[];
  /** Skills named most by the at-level postings that reach your target (share of those naming any). */
  targetSkills: { skill: string; share: number; yours: boolean }[];
  targetSkillBase: number;
  west: {
    total: number;
    atTarget: number;
    /** The state with the most jobs at your level, or null when no job names one. */
    topState: { name: string; jobs: number } | null;
    /** The first job on the Western U.S. list that reaches your target. */
    first: { title: string; company: string } | null;
  };
}

export interface BroadOptions {
  maxYears: number;
  target: number;
  /** The career stage you target (Settings); unset reads as early career. */
  stage?: CareerStage;
  roles: readonly TargetRole[];
  /** Skills you marked as yours. */
  skills: readonly string[];
  /** Your fit rules; postings they hide are left out and counted. Without them nothing is hidden. */
  rules?: FitRulesT;
}

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2);
};

const LEVEL_WORDS = /\b(junior|jr\.?|associate|entry[- ]level|new grad|graduate|mid[- ]level|intermediate|i{1,3}|[12])\b/gi;
/** A title without its team, place and level: "Junior Backend Engineer, Platform" is "Backend Engineer". */
export function baseTitle(title: string): string {
  const head = title.split(/\s*(?:[|([,/–—]| - )\s*/).find((part) => part.trim().length > 2) ?? title;
  return head.replace(LEVEL_WORDS, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** The wider market this week, as the Career Mentor reads it. Null when no posting is open to you. */
export function broadMarket(postings: readonly TechPosting[], day: LocalDate, opts: BroadOptions): BroadMarket | null {
  const { maxYears, target, stage } = opts;
  const roles = [...opts.roles];
  const families = goalFamilies(roles);
  const from = addDays(day, -(ACTIVE_DAYS - 1));
  const mine = new Set(opts.skills.map((s) => s.toLowerCase()));

  const atYourLevel = postings.filter((p) => p.lastSeen >= from && p.firstSeen <= day && openToYou(p) && families.has(p.family) && levelCut(p, maxYears, target, stage) === "ok" && !wrongLevel(p.title, stage));
  const hides = (p: TechPosting) => !!opts.rules && judge(p.fitFacts, opts.rules, { title: p.title, company: p.company, skills: p.skills }).hidden;
  const open = atYourLevel.filter((p) => !hides(p));
  const hiddenByRules = atYourLevel.length - open.length;
  if (open.length === 0) return null;

  const mid = (p: TechPosting) => (p.payMin !== null && p.payMax !== null ? Math.round((p.payMin + p.payMax) / 2) : null);
  const pays = open.flatMap((p) => (mid(p) === null ? [] : [mid(p)!]));
  const reach = open.filter((p) => topReaches(p.payMax, target));

  const missed = new Map<string, { title: string; n: number }>();
  let matched = 0;
  for (const p of open) {
    if (roleFor(p.title, roles)) {
      matched++;
      continue;
    }
    const title = baseTitle(p.title);
    const key = title.toLowerCase();
    missed.set(key, { title: missed.get(key)?.title ?? title, n: (missed.get(key)?.n ?? 0) + 1 });
  }

  const naming = reach.filter((p) => p.skills.length > 0);
  const counts = new Map<string, number>();
  for (const p of naming) for (const s of new Set(p.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);

  // Western findings count remote jobs only, the same rule as the Market tab (owner's rule, 29 Nov 2026).
  const west = westSnapshot(postings, day, { maxYears, target, stage, families, limit: 20, remoteOnly: true, rules: opts.rules });
  const state = west.states[0];
  const first = west.jobs.find((j) => j.atTarget);

  return {
    day,
    target,
    maxYears,
    families: [...families].sort(),
    atLevel: open.length,
    hiddenByRules,
    withPay: pays.length,
    payMedian: median(pays),
    atTarget: reach.length,
    matched,
    unmatched: [...missed.values()].filter((m) => m.n >= 2).sort((a, b) => b.n - a.n || a.title.localeCompare(b.title)).slice(0, 5),
    targetSkills: [...counts.entries()]
      .map(([skill, n]) => ({ skill, share: n / naming.length, yours: mine.has(skill.toLowerCase()) }))
      .sort((a, b) => b.share - a.share || a.skill.localeCompare(b.skill))
      .slice(0, 8),
    targetSkillBase: naming.length,
    west: { total: west.total, atTarget: west.atTarget, topState: state && state.jobs > 0 ? { name: state.name, jobs: state.jobs } : null, first: first ? { title: baseTitle(first.title), company: first.company } : null },
  };
}

/** Below these, a share is too thin to act on. */
export const MIN_COVERAGE_BASE = 40;
export const MIN_SKILL_BASE = 15;
/** Your roles should match at least this share of the at-level jobs open to you. */
export const COVERAGE_FLOOR = 0.6;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const kinds = (b: BroadMarket) => list(b.families.map((f) => FAMILY_LABEL[f].toLowerCase()));

/**
 * The same numbers as plain sentences, for the Mentor's model to read beside its observations.
 * It may quote any number here; a number that is not here or in an observation gets its insight dropped.
 */
export function broadBrief(b: BroadMarket): string {
  const lines = [
    `Jobs open to them this week (in Utah, or remote and open to the U.S.) at their level, in ${kinds(b)} roles: ${b.atLevel}.`,
    b.withPay > 0 ? `Pay: ${b.withPay} of those state it, and the middle one pays ${thousands(b.payMedian ?? 0)}.${b.target > 0 ? ` ${b.atTarget} reach their ${thousands(b.target)} target.` : ""}` : "Pay: none of those state it.",
    `Their target roles match ${b.matched} of the ${b.atLevel} by title.${b.unmatched.length ? ` Commonest titles the roles miss: ${list(b.unmatched.map((u) => `${u.title} (${u.n})`))}.` : ""}`,
    `Western U.S. (13 states, and remote jobs open from there): ${b.west.total} at their level${b.target > 0 ? `, ${b.west.atTarget} reaching the target` : ""}${b.west.topState ? `; most are in ${b.west.topState.name} (${b.west.topState.jobs})` : ""}.`,
    b.targetSkillBase >= MIN_SKILL_BASE ? `Skills named most by the jobs that reach the target (${b.targetSkillBase} name skills): ${b.targetSkills.map((s) => `${s.skill} ${pct(s.share)}${s.yours ? "" : " (not marked as theirs)"}`).join(", ")}.` : "",
    (b.hiddenByRules ?? 0) > 0 ? `${b.hiddenByRules} at your level were left out by your fit rules.` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

/**
 * What in the wider market is worth acting on. Each metric is the week (its Monday), so a
 * count that moves by one a day is not said again as news: the Mentor's memory repeats nothing
 * whose metric is unchanged, and a week later the numbers are fresh.
 */
export function broadObservations(b: BroadMarket | null | undefined, opts: { proofOpen: boolean }): Observation[] {
  if (!b) return [];
  const week = mondayOf(b.day);
  const out: Observation[] = [];

  if (b.target > 0 && b.west.atTarget >= 3) {
    out.push({
      id: "targeting:west-at-target",
      area: "targeting",
      severity: 48,
      metric: week,
      fact: `${b.west.total} jobs at your level are open in the Western U.S. this week, and ${b.west.atTarget} of them state pay that reaches your ${thousands(b.target)} target.${b.west.first ? ` First on the list: ${b.west.first.title} at ${b.west.first.company}.` : ""}`,
      action: "Open Market, then Western U.S., and apply to two of the jobs marked At your target today. Each one links to its posting.",
    });
  }

  if (b.atLevel >= MIN_COVERAGE_BASE && b.matched / b.atLevel < COVERAGE_FLOOR && (b.unmatched[0]?.n ?? 0) >= 3) {
    out.push({
      id: "targeting:role-coverage",
      area: "targeting",
      severity: 46,
      metric: week,
      fact: `Your target roles match ${b.matched} of the ${b.atLevel} jobs at your level open to you this week (${pct(b.matched / b.atLevel)}). The commonest titles they miss: ${list(b.unmatched.slice(0, 3).map((u) => `${u.title} (${u.n})`))}.`,
      action: "Decide which of those titles are jobs you want. The titles each role stands for live in lib/domain/targetRoles.ts: ask Claude to add the ones you want, so the Scout brings those jobs to the Apply tab.",
    });
  }

  // One gap at a time: while a proof project is open, it is the gap being closed.
  const gap = b.targetSkillBase >= MIN_SKILL_BASE && !opts.proofOpen ? b.targetSkills.find((s) => !s.yours && s.share >= 0.25) : undefined;
  if (gap && b.target > 0) {
    out.push({
      id: `skills:target-gap:${gap.skill}`,
      area: "skills",
      severity: 46 + gap.share * 30,
      metric: pct(gap.share),
      fact: `${gap.skill} is named by ${pct(gap.share)} of the ${b.targetSkillBase} jobs at your level that pay ${thousands(b.target)} or more and list skills, and it is not marked as a skill of yours.`,
      action: `If you have used ${gap.skill}, tick it on Growth and add one resume line with a result. If not, build it next: a small repo that uses it, pushed to GitHub.`,
    });
  }
  return out;
}
