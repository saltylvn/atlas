// "Jobs by role" on the Market page (owner's request, 29 Nov 2026): for each target role, how
// many jobs are open, and, separately, the ones that match your skills and experience best.
//
//   counts   all open jobs whose title matches the role; those at your level; those you could
//            work (remote, or in Utah);
//   matches  the closest jobs at your level: skills you have against the skills it asks for
//            (70), and the years it asks against yours (30).
//
// Rules only, from the cleaned postings the Scout records. Pure: no I/O.

import { roleFor } from "./careerAgent";
import { judge, type FitJudgement, type FitRulesT } from "./fitRules";
import type { CareerStage } from "./levelPolicy";
import { isStaffingAgency } from "./staffing";
import { levelCut } from "./west";
import { activeInView, type RegionFilter } from "./marketSnapshot";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

/** Closest matches shown per role. */
export const MATCHES_PER_ROLE = 3;

export interface JobFit {
  title: string;
  company: string;
  url: string;
  /** 0 to 100. */
  fit: number;
  /** Skills it asks for that you have, and the ones you do not (most first, at most 4 each). */
  have: string[];
  missing: string[];
  /** Skills it names at all; 0 when the posting came without a description. */
  asked: number;
  yearsMin: number | null;
  where: "remote" | "utah" | "elsewhere";
  pay: string;
  /** Your fit rules against the posting (tags to show); absent when no rules were given. */
  ruleFit?: FitJudgement;
  /** A staffing agency posted it, not the employer. */
  agency: boolean;
}

export interface RoleJobs {
  role: string;
  /** Open jobs whose title matches the role, any level. */
  all: number;
  /** Of those, not above your level (no senior title, no more years than your limit). */
  atLevel: number;
  /** Of those at your level, remote or in Utah. */
  workable: number;
  matches: JobFit[];
  /** Open jobs for the role that your fit rules hide: left out of every count and match above. */
  hiddenByRules: number;
}

export interface RoleJobsInput {
  postings: readonly TechPosting[];
  today: LocalDate;
  roles: TargetRole[];
  /** Your skills (Growth), compared without case. */
  skills: readonly string[];
  /** Your years of experience, or null when not set. */
  years: number | null;
  /** The most years a posting may ask and still be at your level. */
  maxYears: number;
  /** The career stage you target (Settings); unset reads as early career. */
  stage?: CareerStage;
  /** Which Market view the counts are for; the whole market by default. */
  view?: RegionFilter;
  /** Your fit rules; postings they hide are left out and counted. Without them nothing is hidden. */
  rules?: FitRulesT;
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;

/** How well your years meet what a posting asks: 1 meets it, 0.6 one year short, 0 further; unstated sits at 0.7. */
export function yearsFit(asked: number | null | undefined, yours: number | null): number {
  if (asked === null || asked === undefined) return 0.7;
  if (yours === null) return 0.5;
  return asked <= yours ? 1 : asked - yours <= 1 ? 0.6 : 0;
}

/** One posting against your skills and experience. */
export function jobFit(p: TechPosting, mine: ReadonlySet<string>, years: number | null, ruleFit?: FitJudgement): JobFit {
  const have = p.skills.filter((s) => mine.has(s.toLowerCase()));
  const missing = p.skills.filter((s) => !mine.has(s.toLowerCase()));
  // A posting with no skills listed sits in the middle: nothing to match, nothing missing.
  const skillPart = p.skills.length ? have.length / p.skills.length : 0.5;
  const fit = Math.round(skillPart * 70 + yearsFit(p.yearsMin, years) * 30);
  const where = p.mode === "remote" ? "remote" : p.region === "utah" ? "utah" : "elsewhere";
  const pay = p.payMin && p.payMax ? `${k(p.payMin)}–${k(p.payMax)}` : p.payMin || p.payMax ? k((p.payMin ?? p.payMax)!) : "";
  return { title: p.title, company: p.company, url: p.url, fit, have: have.slice(0, 4), missing: missing.slice(0, 4), asked: p.skills.length, yearsMin: p.yearsMin ?? null, where, pay, ruleFit, agency: isStaffingAgency(p.company) };
}

/** Each target role, in your order: its counts and its closest matches. */
export function roleJobs(input: RoleJobsInput): RoleJobs[] {
  const active = activeInView(input.postings, input.today, input.view ?? "all");
  const mine = new Set(input.skills.map((s) => s.toLowerCase()));
  const byRole = new Map<string, TechPosting[]>(input.roles.map((r) => [r.name, []]));
  // Judged once per posting; with no rules nothing is judged and nothing is hidden.
  const fits = new Map<string, FitJudgement>();
  const hiddenIn = new Map<string, number>(input.roles.map((r) => [r.name, 0]));
  for (const p of active) {
    const role = roleFor(p.title, input.roles);
    if (!role) continue;
    const fit = input.rules ? judge(p.fitFacts, input.rules, { title: p.title, company: p.company, skills: p.skills }) : undefined;
    if (fit?.hidden) {
      hiddenIn.set(role.name, (hiddenIn.get(role.name) ?? 0) + 1);
      continue;
    }
    if (fit) fits.set(p.fingerprint, fit);
    byRole.get(role.name)?.push(p);
  }
  return input.roles.map((r) => {
    const all = byRole.get(r.name) ?? [];
    const atLevel = all.filter((p) => levelCut(p, input.maxYears, 0, input.stage) === "ok");
    const workable = atLevel.filter((p) => p.mode === "remote" || p.region === "utah");
    const matches = atLevel
      .map((p) => ({ p, f: jobFit(p, mine, input.years, fits.get(p.fingerprint)) }))
      .sort((a, b) => b.f.fit - a.f.fit || b.f.have.length - a.f.have.length || b.p.firstSeen.localeCompare(a.p.firstSeen))
      .slice(0, MATCHES_PER_ROLE)
      .map((x) => x.f);
    return { role: r.name, all: all.length, atLevel: atLevel.length, workable: workable.length, matches, hiddenByRules: hiddenIn.get(r.name) ?? 0 };
  });
}

/** Your years of experience from the answer bank ("2", "3+", "2 years"), or null. */
export function yearsOf(answer: string | undefined): number | null {
  const m = /\d+(\.\d+)?/.exec(answer ?? "");
  return m ? Number(m[0]) : null;
}
