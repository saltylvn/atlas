// The weekly positioning memo (owner's approval, 30 Nov 2026): every Monday evening the market
// lead (the Analyst) writes one short memo on where to aim this week, toward the north star: a
// well-paid job as an early-career engineer (lib/domain/northStar.ts).
//
// It is a workflow, not an agent: rules gather the week's facts, one model call words them, and
// code checks the wording before it is shown. A draft that fails a check is not shown; the rules'
// own memo is, labeled as such. Display only: nothing is sent, applied for or changed.
//
//   facts    numbered lines, every figure the memo may use (roles, IT families, certifications,
//            the Salt Lake area, skills you lack), plus the week's signals with their links
//   rules    the memo from the facts alone: the fallback, and the first memo before any AI
//   check    every number in the draft is in the facts; every signal it picks exists (its link
//            and date come from the facts, never from the model); each part is there and short;
//            the aim names a role or IT family from the facts
//
// Pure: data in, a memo and a checklist out. No I/O.

import { z } from "zod";
import type { FamilyOdds, CertValue } from "./itPositioning";
import type { MarketGap } from "./market";
import type { DecideRow } from "./marketDecide";
import type { Signal } from "./marketResearch";
import { NORTH_STAR } from "./northStar";
import { roleFor } from "./careerAgent";
import { isStaffingAgency } from "./staffing";
import { areaOf, saltLakeFirst, type SaltLakeView } from "./saltLake";
import type { TopJob } from "./topTen";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { CareerStage } from "./levelPolicy";
import type { LocalDate } from "./types";

/** Memos kept: about two months of Mondays. */
export const MEMOS_KEPT = 8;
/** Signals the model may pick from, and pick at most. */
export const SIGNALS_OFFERED = 8;
export const WATCH_MAX = 3;
/**
 * A skill gap counts only when at least this share of your roles' postings ask for it (owner's fix,
 * 30 Nov 2026): a memo told you to learn Java at 2%. Below it, Learn falls back to a certification.
 */
export const GAP_MIN_SHARE = 0.1;
export const gapsWorthIt = (gaps: readonly MarketGap[]): MarketGap[] => gaps.filter((g) => g.share >= GAP_MIN_SHARE);

export interface MemoInput {
  today: LocalDate;
  target: number;
  odds: readonly FamilyOdds[];
  certs: readonly CertValue[];
  decided: readonly DecideRow[];
  saltLake: SaltLakeView;
  signals: readonly Signal[];
  gaps: readonly MarketGap[];
  /**
   * Your Top 10 (lib/domain/topTen.ts), best first. When given, the memo's openings and its
   * "Do this week" come from it, so the memo and Apply never pick different jobs.
   */
  top?: readonly TopJob[];
}

export interface MemoFacts {
  /** Every figure the memo may use, one fact a line. */
  facts: string[];
  /** Roles and IT families the aim may name. */
  aimNames: string[];
  /** The signals offered, numbered from 0. */
  signals: Signal[];
}

export interface WatchItem {
  text: string;
  url: string | null;
  source: string;
  at: string | null;
}

export interface Memo {
  forDate: LocalDate;
  aim: string;
  learn: string;
  where: string;
  watch: WatchItem[];
  action: string;
  writer: "model" | "rules";
  /** When the model's draft was set aside, the checks it failed. */
  failed?: string[];
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The week's facts, in plain sentences with their figures. */
export function memoFacts(input: MemoInput): MemoFacts {
  const facts: string[] = [`North star: a well-paid job as an ${NORTH_STAR.level}. Your pay target: ${k(input.target)}.`];
  const roles = input.decided.filter((r) => r.verdict !== "thin");
  roles.slice(0, 3).forEach((r, i) =>
    facts.push(`Target role #${i + 1} by fit: ${r.role}, score ${r.score} of 100, ${r.reachable} openings you could work in 30 days, ${r.thisWeek} new this week${r.payMedian !== null ? `, median pay ${k(r.payMedian)}` : ""}, you cover ${pct(r.coverage)} of what it asks.`),
  );
  const fams = input.odds.filter((o) => !o.thin).slice(0, 3);
  fams.forEach((o, i) =>
    facts.push(`IT family #${i + 1} by your odds: ${o.label}, score ${o.score} of 100, ${o.atLevel} openings at your level${o.payMedian !== null ? `, median pay ${k(o.payMedian)}` : ""}${o.reach !== null ? `, ${pct(o.reach)} of those stating pay reach ${k(input.target)}` : ""}.`),
  );
  for (const c of input.certs.slice(0, 2)) facts.push(`Certification ${c.cert}: named in ${c.n} postings at your level${c.payMedian !== null ? `, median pay ${k(c.payMedian)}` : ""}.`);
  for (const g of gapsWorthIt(input.gaps).slice(0, 3)) facts.push(`Skill you have not marked as yours: ${g.skill}, asked in ${pct(g.share)} of your roles' postings.`);
  const slc = input.saltLake;
  facts.push(`Salt Lake area: ${slc.total} Utah jobs this week${slc.share !== null ? `, ${pct(slc.share)} of the Utah jobs that name a city` : ""}.`);
  if (input.top) input.top.slice(0, 3).forEach((j, i) => facts.push(`Your Top 10 #${i + 1}: ${j.title} at ${j.company}${j.place ? ` in ${j.place}` : ""}.`));
  else for (const j of slc.jobs.filter((x) => x.atLevel).slice(0, 3)) facts.push(`Salt Lake area opening in your target roles, at your level: ${j.posting.title} at ${j.posting.company}${j.posting.city ? ` in ${j.posting.city}` : ""}.`);
  return { facts, aimNames: [...roles.slice(0, 3).map((r) => r.role), ...fams.map((o) => o.label)], signals: input.signals.slice(0, SIGNALS_OFFERED) };
}

const watchOf = (s: Signal): WatchItem => ({ text: s.text, url: s.url, source: s.source, at: s.at });

/** True when a Top 10 job's place names a Salt Lake area city ("Hybrid · Draper, UT · ~20 min"). */
const inSaltLake = (j: Pick<TopJob, "place">) => (j.place ?? "").split(/[·,]/).some((part) => areaOf(part.trim()) === "salt-lake");

/** The memo from the facts alone. */
export function rulesMemo(input: MemoInput): Memo {
  const f = memoFacts(input);
  const role = input.decided.find((r) => r.verdict !== "thin");
  const fam = input.odds.find((o) => !o.thin);
  const cert = input.certs[0];
  const gap = gapsWorthIt(input.gaps)[0];
  // Top 10 #1, or its first Salt Lake area job when there is one; without a Top 10, the Salt Lake pick.
  const pick = input.top ? (input.top.find(inSaltLake) ?? input.top[0]) : undefined;
  const job = input.top ? (pick ? { posting: { title: pick.title, company: pick.company } } : undefined) : input.saltLake.jobs.find((j) => j.atLevel);
  const aim = role
    ? `Aim at ${role.role}: score ${role.score} of 100, ${role.reachable} openings you could work in 30 days${role.payMedian !== null ? `, median pay ${k(role.payMedian)}` : ""}.${fam ? ` Across IT, ${fam.label} has your best odds.` : ""}`
    : fam
      ? `Aim at ${fam.label}: ${fam.atLevel} openings at your level.`
      : "Not enough postings yet to say where to aim. The Scout adds more at every sync.";
  const learn = gap ? `Learn ${gap.skill}: ${pct(gap.share)} of your roles' postings ask for it.` : cert ? `Consider ${cert.cert}: named in ${cert.n} postings at your level.` : "No clear skill gap this week.";
  const where = `Salt Lake area first: ${input.saltLake.total} Utah jobs this week.${job ? ` Start with ${job.posting.title} at ${job.posting.company}.` : ""}`;
  const action = job ? `Apply to ${job.posting.title} at ${job.posting.company} this week.` : role ? `Apply to two ${role.role} openings this week.` : "Check Market again after the next sync.";
  return { forDate: input.today, aim, learn, where, watch: f.signals.slice(0, WATCH_MAX).map(watchOf), action, writer: "rules" };
}

/** What the model returns: the wording, and the signals it picks by number. Links never come from it. */
export const MemoOut = z.object({
  aim: z.string().min(10).max(320),
  learn: z.string().min(10).max(260),
  where: z.string().min(10).max(260),
  watch: z.array(z.object({ signal: z.number().int(), why: z.string().min(3).max(160) })).max(WATCH_MAX),
  action: z.string().min(10).max(200),
});
export type MemoDraft = z.infer<typeof MemoOut>;

const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*%?k?/g) ?? []).map((n) => n.replace(/[%k,]/g, ""));

/**
 * The judge's checklist, in code. Each failed check is named; an empty list means the draft may
 * be shown. The first failure is enough to set it aside.
 */
export function checkMemo(draft: MemoDraft, f: MemoFacts): string[] {
  const failed: string[] = [];
  const known = new Set(f.facts.flatMap(nums));
  const prose = [draft.aim, draft.learn, draft.where, draft.action, ...draft.watch.map((w) => w.why)];
  const unknown = prose.flatMap(nums).filter((n) => !known.has(n));
  if (unknown.length) failed.push(`a figure not in the facts: ${[...new Set(unknown)].slice(0, 3).join(", ")}`);
  if (draft.watch.some((w) => w.signal < 0 || w.signal >= f.signals.length)) failed.push("a signal that was not offered");
  if (new Set(draft.watch.map((w) => w.signal)).size !== draft.watch.length) failed.push("the same signal twice");
  if (f.aimNames.length && !f.aimNames.some((n) => draft.aim.toLowerCase().includes(n.toLowerCase()))) failed.push("an aim that names none of your roles or IT families");
  if (prose.some((p) => /https?:\/\/|www\./i.test(p))) failed.push("a link in the wording");
  return failed;
}

/** The draft as a memo, with each picked signal's text, link and date taken from the facts. */
export function memoFromDraft(draft: MemoDraft, f: MemoFacts, today: LocalDate): Memo {
  return {
    forDate: today,
    aim: draft.aim,
    learn: draft.learn,
    where: draft.where,
    watch: draft.watch.map((w) => ({ ...watchOf(f.signals[w.signal]!), text: `${f.signals[w.signal]!.text}: ${w.why}` })),
    action: draft.action,
    writer: "model",
  };
}

/**
 * The Salt Lake area for the memo (owner's fix, 30 Nov 2026): its count and share from every Utah
 * job, and its openings only from jobs in your target roles, so the memo never points you at a job
 * outside them (the first memo suggested a firmware role). No target roles, no openings.
 */
export function memoSaltLake(active: readonly TechPosting[], roles: readonly TargetRole[], maxYears: number, target: number, stage: CareerStage = "early"): SaltLakeView {
  const all = saltLakeFirst(active, maxYears, target, roles, undefined, stage);
  if (!roles.length) return { ...all, jobs: [] };
  // The memo points only to direct employers in your target roles: never a staffing agency.
  const mine = saltLakeFirst(
    active.filter((p) => roleFor(p.title, [...roles]) !== null && !isStaffingAgency(p.company)),
    maxYears,
    target,
    roles,
    undefined,
    stage,
  );
  return { ...all, jobs: mine.jobs };
}

/** Task titles cap at 200 characters (app/actions/plan.ts). */
const TASK_TITLE_MAX = 200;

/**
 * The memo's "Do this week" as a Plan task (owner's request, 30 Nov 2026): a one-hour, deep-focus
 * career task for today, high priority. The title is the action itself, so the same action is
 * never added twice while the first is open.
 */
export const memoTask = (m: Pick<Memo, "action">, today: LocalDate) => planTask(m.action, "From this week's positioning memo on Market.", today);

/** One career action as a Plan task for today: an hour of deep focus (or `estimateMin`), high priority. Used by the memo and the Top 10. */
export function planTask(action: string, notes: string, today: LocalDate, estimateMin = 60) {
  const a = action.trim().replace(/\s+/g, " ");
  const title = a.length > TASK_TITLE_MAX ? `${a.slice(0, TASK_TITLE_MAX - 1).trimEnd()}…` : a;
  return { title, notes, status: "todo" as const, priority: "high" as const, area: "career" as const, day: today, startTime: null, estimateMin, energy: "deep" as const, recurrence: "none" as const, completedAt: null };
}

/** True when an open task already carries this title. */
export const memoTaskOpen = (tasks: readonly { title: string; status: string }[], title: string): boolean => tasks.some((t) => t.title === title && t.status !== "done");

/** The newest memo first, one a day, at most eight. */
export function keepMemos(memos: readonly Memo[], next: Memo): Memo[] {
  return [next, ...memos.filter((m) => m.forDate !== next.forDate)].slice(0, MEMOS_KEPT);
}
