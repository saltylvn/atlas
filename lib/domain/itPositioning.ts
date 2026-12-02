// Where to aim across IT (owner's request, 30 Nov 2026): every IT engineering family the Scout
// records, ranked by your odds of a strong early-career offer, and what certifications are worth.
// This is the rules base of the market lead's positioning advice.
//
//   odds    for each family: postings open to your level (30 days), how many state pay that reaches
//           your target, the skills they ask for most and how many you have, and how many are remote
//   score   0 to 100: openings at your level 35, pay reaching your target 30, your skill coverage 25,
//           remote share 10
//   certs   certifications named in postings at your level: how often, and the pay of postings
//           that name each against all postings at your level
//
// Pure: postings in, a ranking out. No I/O, no AI.

import { addDays } from "./dates";
import { FAMILIES, FAMILY_LABEL, type Family, type TechPosting } from "./techMarket";
import type { LocalDate } from "./types";
import type { CareerStage } from "./levelPolicy";
import { topReaches } from "./payRule";
import { levelCut } from "./west";

export const ODDS_DAYS = 30;
export const WEIGHTS = { openings: 35, pay: 30, skills: 25, remote: 10 } as const;
/** Fewer postings at your level than this and a family's figures are marked thin. */
export const THIN = 10;

export interface FamilyOdds {
  family: Family;
  label: string;
  /** Postings seen in 30 days, any level. */
  all: number;
  /** Open to your level: not senior, staff, manager or intern, and not asking more years than your rule. */
  atLevel: number;
  payN: number;
  payMedian: number | null;
  /** Share of at-level postings stating pay that reach your target. */
  reach: number | null;
  skills: { skill: string; share: number; yours: boolean }[];
  coverage: number;
  remoteShare: number;
  score: number;
  thin: boolean;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2);
};
const mid = (p: TechPosting) => (p.payMin !== null && p.payMax !== null ? (p.payMin + p.payMax) / 2 : null);

/** The postings at your level in the window: the base of everything here. */
export function atYourLevel(postings: readonly TechPosting[], today: LocalDate, maxYears: number, target: number, stage: CareerStage = "early"): TechPosting[] {
  const from = addDays(today, -(ODDS_DAYS - 1));
  return postings.filter((p) => p.lastSeen >= from && levelCut(p, maxYears, target, stage) === "ok");
}

/** Every IT family, best odds first. */
export function familyOdds(input: { postings: readonly TechPosting[]; mySkills: readonly string[]; today: LocalDate; maxYears: number; target: number; stage?: CareerStage }): FamilyOdds[] {
  const from = addDays(input.today, -(ODDS_DAYS - 1));
  const mine = new Set(input.mySkills.map((s) => s.toLowerCase()));
  const level = atYourLevel(input.postings, input.today, input.maxYears, input.target, input.stage);
  const most = Math.max(1, ...FAMILIES.map((f) => level.filter((p) => p.family === f).length));
  return FAMILIES.map((family): FamilyOdds => {
    const ps = level.filter((p) => p.family === family);
    const pays = ps.flatMap((p) => (mid(p) === null ? [] : [mid(p)!]));
    const reach = pays.length ? ps.filter((p) => mid(p) !== null && topReaches(p.payMax, input.target)).length / pays.length : null;
    const asked = ps.filter((p) => p.skills.length > 0);
    const counts = new Map<string, number>();
    for (const p of asked) for (const s of new Set(p.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);
    const skills = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([skill, n]) => ({ skill, share: n / asked.length, yours: mine.has(skill.toLowerCase()) }));
    const weight = skills.reduce((s, x) => s + x.share, 0);
    const coverage = weight ? skills.filter((x) => x.yours).reduce((s, x) => s + x.share, 0) / weight : 0;
    const remoteShare = ps.length ? ps.filter((p) => p.mode === "remote").length / ps.length : 0;
    // Openings on a square-root scale, so one huge family does not flatten the rest.
    const score = Math.round(WEIGHTS.openings * Math.sqrt(ps.length / most) + WEIGHTS.pay * (reach ?? 0) + WEIGHTS.skills * coverage + WEIGHTS.remote * remoteShare);
    return { family, label: FAMILY_LABEL[family], all: input.postings.filter((p) => p.lastSeen >= from && p.family === family).length, atLevel: ps.length, payN: pays.length, payMedian: median(pays), reach, skills, coverage, remoteShare, score, thin: ps.length < THIN };
  }).sort((a, b) => b.score - a.score || b.atLevel - a.atLevel);
}

export interface CertValue {
  cert: string;
  n: number;
  /** Share of at-level postings with a description that name it. */
  share: number;
  /** Median stated pay of the postings that name it, when 3 or more state pay. */
  payMedian: number | null;
  /** The families that name it most. */
  families: string[];
}

/** Certifications named in postings at your level, most named first (3 or more postings). */
export function certValue(postings: readonly TechPosting[], today: LocalDate, maxYears: number, target: number, max = 8, stage: CareerStage = "early"): { certs: CertValue[]; base: number; payMedian: number | null } {
  const level = atYourLevel(postings, today, maxYears, target, stage).filter((p) => p.skills.length > 0 || (p.certs?.length ?? 0) > 0);
  const by = new Map<string, TechPosting[]>();
  for (const p of level) for (const c of new Set(p.certs ?? [])) by.set(c, [...(by.get(c) ?? []), p]);
  const certs = [...by]
    .filter(([, ps]) => ps.length >= 3)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([cert, ps]): CertValue => {
      const pays = ps.flatMap((p) => (mid(p) === null ? [] : [mid(p)!]));
      const fam = new Map<Family, number>();
      for (const p of ps) fam.set(p.family, (fam.get(p.family) ?? 0) + 1);
      return { cert, n: ps.length, share: ps.length / level.length, payMedian: pays.length >= 3 ? median(pays) : null, families: [...fam].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f]) => FAMILY_LABEL[f]) };
    });
  return { certs, base: level.length, payMedian: median(level.flatMap((p) => (mid(p) === null ? [] : [mid(p)!]))) };
}

/** One plain line on where to aim, from the ranking: the rules' advice until the weekly memo adds more. */
export function aimLine(odds: readonly FamilyOdds[], target: number): string {
  const solid = odds.filter((o) => !o.thin);
  const top = solid.slice(0, 3);
  if (top.length === 0) return "Not enough postings at your level yet to rank the IT families. The Scout adds more at every sync.";
  const k = `$${Math.round(target / 1000)}k`;
  const best = top[0]!;
  return `Best odds at your level: ${top.map((o) => o.label).join(", then ")}. ${best.label} has ${best.atLevel} openings at your level${best.reach !== null ? `, ${Math.round(best.reach * 100)}% of those stating pay reach ${k}` : ""}, and you cover ${Math.round(best.coverage * 100)}% of its most asked skills.`;
}

/** A number with its English suffix: 1st, 2nd, 3rd, 11th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** A rank in words: "1st best fit", "2nd best fit", "3rd best fit" (owner's wording, 30 Nov 2026: no "#2 2nd"). */
export function fitRank(position: number): string {
  return `${ordinal(position)} best fit`;
}
