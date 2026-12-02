// "Decide", at the top of the Market page (owner's request, 29 Nov 2026): the market's numbers
// turned into a decision about which target roles to prioritize. One row per target role, scored
// by rules from the Analyst's report and your own applications, with a verdict and its reason,
// and a few plain sentences on what changed this week.
//
// A decision table: every number is computed here, none by a model. Small samples say so and
// get no verdict. Pure: records in, rows and sentences out. No I/O.

import { daysBetween } from "./dates";
import { ordinal } from "./itPositioning";
import type { MarketGap, RoleMarket } from "./market";
import type { Application, LocalDate } from "./types";

/** Fewer postings than this in 30 days and a role's numbers are too thin for a verdict. */
export const DECIDE_MIN_POSTINGS = 10;
/** Fewer applications older than a week than this and a reply rate is not shown. */
export const DECIDE_MIN_APPLIED = 4;
/** Last week's count must reach this for a week-over-week change to be stated. */
export const DECIDE_MIN_WEEK = 5;
/** A week-over-week change smaller than this is not news. */
export const DECIDE_NEWS = 0.2;

const POSITIVE = new Set(["replied", "interview", "offer"]);

export type Verdict = "prioritize" | "keep" | "reconsider" | "thin";

export const VERDICT_LABEL: Record<Verdict, string> = { prioritize: "Prioritize", keep: "Keep", reconsider: "Reconsider", thin: "Too little data" };

export interface DecideInput {
  today: LocalDate;
  /** Your target roles, first is the one you want most. */
  roles: readonly string[];
  /** The Analyst's numbers per role (lib/domain/market.ts). */
  market: readonly RoleMarket[];
  /** Skills the market asks for that you have not marked as yours. */
  gaps: readonly MarketGap[];
  targetSalary: number;
  applications: readonly Pick<Application, "appliedOn" | "status" | "targetRole">[];
}

export interface DecideRow {
  role: string;
  /** Its place on your Target Roles list, from 1. */
  rank: number;
  /** Postings in 30 days, and how many of them you could work (remote or local). */
  postings: number;
  reachable: number;
  thisWeek: number;
  lastWeek: number;
  /** This week against last, as a fraction (0.25 = up 25%), or null when last week is too small to compare. */
  change: number | null;
  payMedian: number | null;
  payListed: number;
  /** Median pay minus your target, or null when no posting states pay. */
  payGap: number | null;
  /** How much of what the role asks for you already have, 0 to 1. */
  coverage: number;
  /** Your applications to it older than a week, and how many got a reply. */
  applied: number;
  replies: number;
  replyRate: number | null;
  /** 0 to 100: pool 35, coverage 25, pay 20, trend 10, replies 10. */
  score: number;
  verdict: Verdict;
  /** One sentence: the numbers behind the verdict. */
  reason: string;
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

function scoreOf(r: Omit<DecideRow, "score" | "verdict" | "reason">, biggestPool: number, target: number): number {
  // The pool, on a log scale: twice the openings is not twice as good.
  const pool = biggestPool > 0 ? Math.log1p(r.reachable) / Math.log1p(biggestPool) : 0;
  // Pay: full marks at your target, none at 70% of it; unknown pay sits in the middle.
  const pay = r.payMedian === null || target <= 0 ? 0.5 : Math.max(0, Math.min(1, (r.payMedian / target - 0.7) / 0.3));
  const trend = r.change === null ? 0.5 : r.change >= DECIDE_NEWS ? 1 : r.change <= -DECIDE_NEWS ? 0 : 0.5;
  // Replies: one in four is excellent; unknown sits in the middle.
  const replies = r.replyRate === null ? 0.5 : Math.min(1, r.replyRate / 0.25);
  return Math.round(pool * 35 + r.coverage * 25 + pay * 20 + trend * 10 + replies * 10);
}

function reasonOf(r: Omit<DecideRow, "verdict" | "reason">, target: number): string {
  const parts = [`${r.reachable} of ${r.postings} openings are ones you could work`];
  if (r.payMedian !== null && target > 0) parts.push(r.payGap! >= 0 ? `median pay ${k(r.payMedian)} meets your ${k(target)} target` : `median pay ${k(r.payMedian)} is ${k(-r.payGap!)} under your target`);
  else parts.push("no posting states pay");
  parts.push(`you cover ${pct(r.coverage)} of what it asks`);
  if (r.change !== null && Math.abs(r.change) >= DECIDE_NEWS) parts.push(`new postings ${r.change > 0 ? "up" : "down"} ${pct(Math.abs(r.change))} on last week`);
  if (r.replyRate !== null) parts.push(`${r.replies} of your ${r.applied} applications got a reply`);
  return `${parts.join("; ")}.`;
}

/** One row per target role, in your order. Sort by `score` to rank them by opportunity. */
export function decideRows(input: DecideInput): DecideRow[] {
  const mature = input.applications.filter((a) => a.appliedOn && a.status !== "saved" && daysBetween(a.appliedOn, input.today) >= 7);
  const base = input.roles.map((role, i) => {
    const m = input.market.find((x) => x.role === role);
    const mine = mature.filter((a) => a.targetRole === role);
    const replies = mine.filter((a) => POSITIVE.has(a.status)).length;
    const postings = m?.postings ?? 0;
    const payMedian = m?.payMedian ?? null;
    return {
      role,
      rank: i + 1,
      postings,
      reachable: Math.round(postings * (m?.reachable ?? 0)),
      thisWeek: m?.thisWeek ?? 0,
      lastWeek: m?.lastWeek ?? 0,
      change: m && m.lastWeek >= DECIDE_MIN_WEEK ? (m.thisWeek - m.lastWeek) / m.lastWeek : null,
      payMedian,
      payListed: m?.payListed ?? 0,
      payGap: payMedian === null ? null : payMedian - input.targetSalary,
      coverage: m?.coverage ?? 0,
      applied: mine.length,
      replies,
      replyRate: mine.length >= DECIDE_MIN_APPLIED ? replies / mine.length : null,
    };
  });
  const biggestPool = Math.max(0, ...base.map((r) => r.reachable));
  return base.map((r) => {
    const scored = { ...r, score: scoreOf(r, biggestPool, input.targetSalary) };
    const verdict: Verdict = r.postings < DECIDE_MIN_POSTINGS ? "thin" : scored.score >= 60 ? "prioritize" : scored.score >= 40 ? "keep" : "reconsider";
    const reason = verdict === "thin" ? `Only ${r.postings} posting${r.postings === 1 ? "" : "s"} in 30 days: too few to judge. Check its job titles on Target Roles.` : reasonOf(scored, input.targetSalary);
    return { ...scored, verdict, reason };
  });
}

/** The Decide order, in one place: too-little-data roles last, then score high to low, then your list order. */
export function rankDecide(rows: readonly DecideRow[]): DecideRow[] {
  return [...rows].sort((a, b) => Number(a.verdict === "thin") - Number(b.verdict === "thin") || b.score - a.score || a.rank - b.rank);
}

/** Each judged role's place by score, from 1 (thin roles get none): the order Market's Decide table shows. */
export function strengthPositions(rows: readonly DecideRow[]): Map<string, number> {
  const judged = rankDecide(rows).filter((r) => r.verdict !== "thin");
  return new Map(judged.map((r, i) => [r.role, i + 1]));
}

/** The one line that says how strong a role is for you, from the same row Market uses; null without a row. */
export function roleStrengthLine(row: DecideRow | undefined, position: number | null): string | null {
  if (!row) return null;
  if (row.verdict === "thin") return "Market strength: too little data";
  const base = `Market strength ${row.score} of 100 · ${VERDICT_LABEL[row.verdict]}`;
  return position === null ? base : `${base} · ${ordinal(position)} best fit`;
}

/** When the best-scoring role is not your first: the one line that says so, or null. */
export function orderNote(rows: readonly DecideRow[]): string | null {
  const judged = rows.filter((r) => r.verdict !== "thin");
  const best = [...judged].sort((a, b) => b.score - a.score)[0];
  const first = rows[0];
  if (!best || !first || best.role === first.role) return null;
  if (first.verdict !== "thin" && best.score - first.score < 8) return null;
  return `${best.role} scores highest (${best.score}) but is ${best.rank} on your list; ${first.role}, your first, ${first.verdict === "thin" ? "has too few postings to score" : `scores ${first.score}`}. Reorder on Target Roles if the numbers match what you want.`;
}

/** What changed this week, most notable first: at most five plain sentences, each from the numbers above. */
export function whatChanged(input: DecideInput, rows: readonly DecideRow[] = decideRows(input)): string[] {
  const out: string[] = [];
  const judged = rows.filter((r) => r.verdict !== "thin");
  for (const r of [...judged].filter((x) => x.change !== null && Math.abs(x.change) >= DECIDE_NEWS).sort((a, b) => Math.abs(b.change!) - Math.abs(a.change!)).slice(0, 2)) {
    out.push(`${r.role}: ${r.thisWeek} new postings this week, ${r.change! > 0 ? "up" : "down"} ${pct(Math.abs(r.change!))} from ${r.lastWeek} last week.`);
  }
  const pool = [...judged].sort((a, b) => b.reachable - a.reachable)[0];
  if (pool && pool.reachable > 0) out.push(`Biggest pool you could work: ${pool.role}, ${pool.reachable} openings in 30 days.`);
  const paid = judged.filter((r) => r.payMedian !== null && r.payListed >= 3);
  const top = [...paid].sort((a, b) => b.payMedian! - a.payMedian!)[0];
  if (top && input.targetSalary > 0) out.push(`Best pay: ${top.role}, median ${k(top.payMedian!)} from ${top.payListed} postings that state it (${top.payGap! >= 0 ? `${k(top.payGap!)} over` : `${k(-top.payGap!)} under`} your target).`);
  const gap = input.gaps[0];
  if (gap) out.push(`Most asked skill you have not marked as yours: ${gap.skill}, in ${pct(gap.share)} of your roles' postings${gap.roles[0] ? ` (most in ${gap.roles[0]})` : ""}.`);
  return out.slice(0, 5);
}
