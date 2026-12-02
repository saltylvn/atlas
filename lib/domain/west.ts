// The Western U.S. view of the tech market (owner's request, 25 Nov 2026): jobs at your level in
// the 13 western states, and remote jobs someone living there can take.
//
// A view over the cleaned layer (tech_postings), not a new region in it: "west" is worked out
// from the states each posting names, so nothing stored changes and the other tabs are untouched.
//
// Three kinds of job count as western:
//   in-state     names a western state and is on-site, hybrid or does not say
//   remote-west  remote, and limited to states that include a western one (or to Pacific or
//                Mountain time, which places.ts reads as those states)
//   remote-us    remote and open across the U.S., so the West is included
// A remote job limited to other states, and one open beyond the U.S. (the International tab), are not.
//
// Nothing above your level (levelFit, lib/domain/levelPolicy.ts, follows your career stage):
// senior, staff, lead and manager titles are left out, and so is any posting that asks for more
// years than your level rule allows. Internships are left out too. Most titles state no level,
// so pay is read as a signal as well: a posting with no level and no years stated whose lowest
// pay is far above your target is a senior role in practice, and is left out (the first live read
// listed $500k research roles as "at your level"). Jobs your fit rules hide (a Never item, a
// Must have missing) are left out too, when the rules are passed. What was left out is counted,
// so the view says what it is not showing.
//
// Pure: rows in, a snapshot out. No I/O.

import { addDays } from "./dates";
import { judge, type FitRulesT } from "./fitRules";
import { sourceGroup } from "./jobSources";
import { levelFit, type CareerStage } from "./levelPolicy";
import { topReaches } from "./payRule";
import { ACTIVE_DAYS, type Family, type Mode, type Seniority, type TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

/** The Census Bureau's West region: the Pacific and Mountain states. */
export const WEST_STATES = ["WA", "OR", "CA", "NV", "ID", "MT", "WY", "UT", "CO", "AZ", "NM", "AK", "HI"] as const;
export type WestState = (typeof WEST_STATES)[number];
export const WEST_STATE_NAME: Record<WestState, string> = {
  WA: "Washington",
  OR: "Oregon",
  CA: "California",
  NV: "Nevada",
  ID: "Idaho",
  MT: "Montana",
  WY: "Wyoming",
  UT: "Utah",
  CO: "Colorado",
  AZ: "Arizona",
  NM: "New Mexico",
  AK: "Alaska",
  HI: "Hawaii",
};
const WEST: ReadonlySet<string> = new Set(WEST_STATES);

export type WestKind = "in-state" | "remote-west" | "remote-us";
export const WEST_KIND_LABEL: Record<WestKind, string> = { "in-state": "In a western state", "remote-west": "Remote, western states", "remote-us": "Remote, anywhere in the U.S." };

/** The western states a posting names. A Utah posting that names only a city is Utah. */
export function westStatesOf(p: Pick<TechPosting, "states" | "region">): WestState[] {
  const named = (p.states ?? []).filter((s): s is WestState => WEST.has(s));
  return named.length === 0 && p.region === "utah" ? ["UT"] : named;
}

/** Which kind of western job a posting is, or null when it is not one. Since 29 Nov 2026 the Market tab counts remote western jobs only (remoteOnly). */
export function westKind(p: Pick<TechPosting, "states" | "region" | "mode">, remoteOnly = false): WestKind | null {
  if (remoteOnly && p.mode !== "remote") return null;
  if (westStatesOf(p).length > 0) return p.mode === "remote" ? "remote-west" : "in-state";
  return p.mode === "remote" && p.region === "us" && (p.states ?? []).length === 0 ? "remote-us" : null;
}

export type LevelCut = "ok" | "senior" | "years" | "intern" | "pay";

const payMidOf = (p: Pick<TechPosting, "payMin" | "payMax">): number | null => (p.payMin !== null && p.payMax !== null ? Math.round((p.payMin + p.payMax) / 2) : null);

/** Whether a posting is at your level, and if not, why it is left out. The rule is levelFit (levelPolicy.ts); `target` 0 turns the pay rule off. */
export function levelCut(p: Pick<TechPosting, "title" | "seniority" | "yearsMin" | "payMin" | "payMax">, maxYears: number, target = 0, stage: CareerStage = "early"): LevelCut {
  const v = levelFit(p, { stage, maxYears, target });
  if (v.fit === "below") return "intern";
  if (v.fit !== "above") return "ok";
  return v.cause === "years" ? "years" : v.cause === "pay" ? "pay" : "senior";
}

export interface WestJob {
  fingerprint: string;
  title: string;
  company: string;
  family: Family;
  seniority: Seniority;
  mode: Mode;
  kind: WestKind;
  states: WestState[];
  payMin: number | null;
  payMax: number | null;
  /** The middle of the stated pay range, yearly U.S. dollars, or null. */
  payMid: number | null;
  yearsMin: number | null;
  url: string;
  firstSeen: LocalDate;
  /** Stated pay whose top reaches your target. */
  atTarget: boolean;
}

export interface WestStateRow {
  code: WestState;
  name: string;
  jobs: number;
  withPay: number;
  payMedian: number | null;
}

export interface WestSnapshot {
  day: LocalDate;
  /** Your salary target, yearly U.S. dollars (0 when none is set). */
  target: number;
  maxYears: number;
  /** Active western tech postings in your kinds of role, before the level rule. */
  found: number;
  /** What the level rule and your fit rules left out of them, and western postings in other kinds of role. */
  leftOut: { senior: number; years: number; intern: number; pay: number; rules: number; otherFamily: number };
  /** Jobs at your level. */
  total: number;
  byKind: Record<WestKind, number>;
  withPay: number;
  payMedian: number | null;
  atTarget: number;
  /** All 13 states, most jobs first; a state with none is listed with 0. */
  states: WestStateRow[];
  companies: number;
  /** The jobs to look at: at your target first, then pay not stated, then below it; a stated level first, then the newest. */
  jobs: WestJob[];
  /** Jobs at your level not in the list (its length is capped). */
  more: number;
  sources: { name: string; n: number }[];
}

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2);
};

export interface WestOptions {
  maxYears: number;
  target: number;
  /** The kinds of role to show (your roles' families). */
  families: ReadonlySet<Family>;
  /** Most jobs listed. */
  limit?: number;
  /** Most jobs listed from one company, so one big board does not fill the list. */
  perCompany?: number;
  /** The career stage you target (Settings); unset reads as early career. */
  stage?: CareerStage;
  /** Remote jobs only: on-site and hybrid western jobs are left out entirely (the Market tab's rule). */
  remoteOnly?: boolean;
  /** Your fit rules: a job they hide is left out and counted. None passed, none applied. */
  rules?: FitRulesT;
}

/** The Western U.S. view for one day, from postings seen in the last 7 days. */
export function westSnapshot(postings: readonly TechPosting[], day: LocalDate, opts: WestOptions): WestSnapshot {
  const { maxYears, target, families, limit = 60, perCompany = 4 } = opts;
  const from = addDays(day, -(ACTIVE_DAYS - 1));
  const leftOut = { senior: 0, years: 0, intern: 0, pay: 0, rules: 0, otherFamily: 0 };
  const kept: WestJob[] = [];
  const sources = new Map<string, number>();
  let found = 0;
  for (const p of postings) {
    if (p.lastSeen < from || p.firstSeen > day) continue;
    const kind = westKind(p, opts.remoteOnly ?? false);
    if (!kind) continue;
    if (!families.has(p.family)) {
      leftOut.otherFamily++;
      continue;
    }
    found++;
    const cut = levelCut(p, maxYears, target, opts.stage);
    if (cut !== "ok") {
      leftOut[cut]++;
      continue;
    }
    if (opts.rules && judge(p.fitFacts, opts.rules, { title: p.title, company: p.company, skills: p.skills }).hidden) {
      leftOut.rules++;
      continue;
    }
    const payMid = payMidOf(p);
    kept.push({
      fingerprint: p.fingerprint,
      title: p.title,
      company: p.company,
      family: p.family,
      seniority: p.seniority,
      mode: p.mode,
      kind,
      states: westStatesOf(p),
      payMin: p.payMin,
      payMax: p.payMax,
      payMid,
      yearsMin: p.yearsMin ?? null,
      url: p.url,
      firstSeen: p.firstSeen,
      atTarget: topReaches(p.payMax, target),
    });
    for (const g of new Set(p.sources.map(sourceGroup))) sources.set(g, (sources.get(g) ?? 0) + 1);
  }

  const byKind: Record<WestKind, number> = { "in-state": 0, "remote-west": 0, "remote-us": 0 };
  const perState = new Map<WestState, { jobs: number; pay: number[] }>(WEST_STATES.map((s) => [s, { jobs: 0, pay: [] }]));
  for (const j of kept) {
    byKind[j.kind]++;
    for (const s of j.states) {
      const row = perState.get(s)!;
      row.jobs++;
      if (j.payMid !== null) row.pay.push(j.payMid);
    }
  }
  const pays = kept.flatMap((j) => (j.payMid === null ? [] : [j.payMid]));

  // The list: at your target first, then pay not stated (it may still reach it), then stated below
  // it. Within each: a level you can check first (junior or mid in the title, or years stated),
  // then the newest, then the higher pay.
  const payRank = (j: WestJob) => (j.atTarget ? 2 : j.payMid === null ? 1 : target > 0 ? 0 : 2);
  const levelKnown = (j: WestJob) => Number(j.seniority === "junior" || j.seniority === "mid" || j.yearsMin !== null);
  const ranked = [...kept].sort((a, b) => payRank(b) - payRank(a) || levelKnown(b) - levelKnown(a) || b.firstSeen.localeCompare(a.firstSeen) || (b.payMid ?? -1) - (a.payMid ?? -1) || a.fingerprint.localeCompare(b.fingerprint));
  const taken = new Map<string, number>();
  const jobs: WestJob[] = [];
  for (const j of ranked) {
    if (jobs.length >= limit) break;
    const c = j.company.toLowerCase();
    if ((taken.get(c) ?? 0) >= perCompany) continue;
    taken.set(c, (taken.get(c) ?? 0) + 1);
    jobs.push(j);
  }

  return {
    day,
    target,
    maxYears,
    found,
    leftOut,
    total: kept.length,
    byKind,
    withPay: pays.length,
    payMedian: median(pays),
    atTarget: kept.filter((j) => j.atTarget).length,
    states: WEST_STATES.map((code) => ({ code, name: WEST_STATE_NAME[code], jobs: perState.get(code)!.jobs, withPay: perState.get(code)!.pay.length, payMedian: median(perState.get(code)!.pay) })).sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name)),
    companies: new Set(kept.map((j) => j.company.toLowerCase())).size,
    jobs,
    more: kept.length - jobs.length,
    sources: [...sources.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)),
  };
}
