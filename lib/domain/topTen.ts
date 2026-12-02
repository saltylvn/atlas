// The Top 10 to apply to (owner's request, 30 Nov 2026): one ranking of the jobs worth applying
// to now, from three places, best fit first. Apply, the night shift, the MCP apply_queue tool, the
// memo and the Mentor all read this one list (docs/superpowers/specs/2026-11-30-fit-rules-and-top-ten-design.md).
//
//   pool     your Apply Queue, Good fits from the last 14 days, and Market postings seen this week
//            in your target roles at your level; anything your fit rules hide is left out and counted
//   one job  the same job from two places shows once: the queued one, else the Good fit
//   score    the queue's own score (kitScore), a Good fit's fit score, or a base for a Market
//            posting, each plus the same level and freshness terms (jobTerms; a posting that states
//            neither a level nor years is kept, 10 lower), your fit-rule
//            adjustment, the strength of the job's role on Market (its decide score × 0.2), and a
//            bonus when you know someone at its company (referrals.ts)
//
// Rules only: the Mentor adds a note per job in its morning run (lib/domain/topTenNotes.ts). Pure.

import { roleFor } from "./careerAgent";
import { addDays } from "./dates";
import { judge, type FitFacts, type FitJudgement, type FitRulesT } from "./fitRules";
import { levelFit, type CareerStage, type LevelPrefs } from "./levelPolicy";
import type { MarketGap } from "./market";
import type { DecideRow } from "./marketDecide";
import { planTask } from "./positioningMemo";
import { referralAt, REFERRAL_BONUS } from "./referrals";
import { jobTerms, kitScore } from "./scoutFocus";
import { AGENCY_PENALTY, isStaffingAgency } from "./staffing";
import type { TargetRole } from "./targetRoles";
import { isActive, type TechPosting } from "./techMarket";
import type { Approval, Contact, JobMatch, LocalDate } from "./types";

export const TOP_TEN = 10;
/** A Market posting has no fit score of its own: this stands in, so it lands near a Good fit with the same signals. */
export const MARKET_BASE = 50;
export { AGENCY_PENALTY };
/** How far back Good fits count. Market postings count while active (techMarket.ts isActive). */
export const FIT_DAYS = 14;
/** A role's Market strength (0 to 100) adds this share to each of its jobs. */
const STRENGTH = 0.2;

export type TopSource = "queue" | "fit" | "market";
export const TOP_SOURCE_LABEL: Record<TopSource, string> = { queue: "In your Apply Queue", fit: "Good fit", market: "From Market" };

export interface TopJob {
  id: string;
  source: TopSource;
  title: string;
  company: string;
  url: string;
  place: string | null;
  pay: string | null;
  level: string | null;
  years: number | null;
  postedAt: string | null;
  /** Where Atlas found it: a board or feed. */
  from: string;
  kitId: string | null;
  matchId: string | null;
  fingerprint: string | null;
  role: string | null;
  score: number;
  /** Why it ranks here, in a few words each. */
  why: string[];
  /** Its role on Market, from the same rows the memo and Market use. */
  market: string[];
  fit: FitJudgement;
  /** A Good fit's thumbs, so the list can show them. */
  rating?: number;
  /** Someone you know at its company (first name), when you do. */
  referral?: { id: string; name: string };
}

export interface TopTenInput {
  kits: readonly Approval[];
  matches: readonly JobMatch[];
  perfect: ReadonlySet<string>;
  postings: readonly TechPosting[];
  roles: readonly TargetRole[];
  decided: readonly DecideRow[];
  gaps: readonly MarketGap[];
  rules: FitRulesT;
  today: LocalDate;
  maxYears: number;
  target: number;
  /** The career stage you target (Settings). */
  stage: CareerStage;
  /** Your contacts, to find who you know at each job's company. */
  contacts?: readonly Contact[];
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
/** "Software Engineer at Acme" → its title and company. */
const split = (t: string) => {
  const i = t.lastIndexOf(" at ");
  return i > 0 ? { title: t.slice(0, i), company: t.slice(i + 4) } : { title: t, company: "" };
};
const payOf = (p: Pick<TechPosting, "payMin" | "payMax">) => (p.payMin !== null && p.payMax !== null ? (p.payMin === p.payMax ? k(p.payMin) : `${k(p.payMin)} to ${k(p.payMax)}`) : null);

/** A staffing agency's job ranks lower and says why: the same on all three paths. */
function agencyTerms(company: string): { why: string[]; penalty: number } {
  return isStaffingAgency(company) ? { why: ["a staffing agency posted it"], penalty: AGENCY_PENALTY } : { why: [], penalty: 0 };
}

/**
 * A job's reasons as its Top 10 card shows them: the "you know … there" reason is left out when
 * the card already shows it as a link. `why` itself keeps it for every other reader.
 */
export function shownWhy(j: Pick<TopJob, "why" | "referral">): string[] {
  if (!j.referral) return j.why;
  const known = `you know ${j.referral.name} there`;
  return j.why.filter((w) => w !== known);
}

/** Someone you know at the company ranks the job higher and says who: the same on all three paths. */
function referralTerms(company: string, contacts: readonly Contact[]): { why: string[]; bonus: number; referral?: { id: string; name: string } } {
  const who = referralAt(company, contacts);
  if (!who) return { why: [], bonus: 0 };
  const name = who.name.trim().split(" ")[0] ?? who.name;
  return { why: [`you know ${name} there`], bonus: REFERRAL_BONUS, referral: { id: who.id, name } };
}

/** The role's Market facts, in sentences, numbers only from the rows. */
function marketLines(role: string | null, decided: readonly DecideRow[], gaps: readonly MarketGap[], target: number): string[] {
  const r = role ? decided.find((d) => d.role === role) : undefined;
  if (!r) return [];
  const lines = [`${r.role}: ${r.reachable} openings you could work in 30 days${r.payMedian !== null ? `, median pay ${k(r.payMedian)} (your target ${k(target)})` : ""}.`];
  lines.push(`You cover ${pct(r.coverage)} of what it asks.`);
  const gap = gaps.find((g) => g.roles.includes(r.role) && g.share >= 0.1);
  if (gap) lines.push(`${gap.skill} is asked in ${pct(gap.share)} of your roles' postings.`);
  return lines;
}

export function topTen(input: TopTenInput): { jobs: TopJob[]; pool: number; hidden: number; hiddenBy: Record<string, number> } {
  const { today, rules, roles, decided } = input;
  const prefs: LevelPrefs = { stage: input.stage, maxYears: input.maxYears, target: input.target };
  const strength = (role: string | null) => Math.round((decided.find((d) => d.role === role)?.score ?? 0) * STRENGTH);
  const seen = new Set<string>();
  const keys = (url: string, company: string, title: string) => [url ? `u:${norm(url)}` : "", company ? `t:${norm(company)}|${norm(title)}` : ""].filter(Boolean);
  const claim = (ks: string[]) => {
    if (ks.some((x) => seen.has(x))) return false;
    for (const x of ks) seen.add(x);
    return true;
  };
  const all: TopJob[] = [];
  const add = (j: Omit<TopJob, "score" | "market"> & { base: number }) => {
    const { base, ...rest } = j;
    const ref = referralTerms(j.company, input.contacts ?? []);
    all.push({ ...rest, why: [...j.why, ...ref.why], ...(ref.referral ? { referral: ref.referral } : {}), score: base + ref.bonus + j.fit.adjust + strength(j.role), market: marketLines(j.role, decided, input.gaps, input.target) });
  };

  // 1. Your Apply Queue.
  const byId = new Map(input.matches.map((m) => [m.id, m]));
  for (const kit of input.kits) {
    const m = kit.matchId ? byId.get(kit.matchId) : undefined;
    const s = kitScore(kit, m, today, input.perfect, input.maxYears, input.stage);
    if (!s) continue;
    const t = m ? { title: m.title, company: m.company } : split(kit.title);
    if (!claim(keys(kit.url, t.company, t.title))) continue;
    const role = m?.role ?? roleFor(t.title, [...roles])?.name ?? null;
    const agency = agencyTerms(t.company);
    add({ id: kit.id, source: "queue", ...t, url: kit.url, place: m?.location ?? null, pay: m && /\$\s?\d/.test(m.payText) ? m.payText : null, level: null, years: levelFit({ title: t.title, text: kit.detail }, { ...prefs, target: 0 }).years, postedAt: m?.postedAt ?? null, from: m?.source ?? "Saved by you", kitId: kit.id, matchId: m?.id ?? null, fingerprint: null, role, why: [...s.why, ...agency.why], fit: judge(m?.fitFacts, rules, { title: t.title, company: t.company, skills: m?.skills ?? [] }), base: s.score - agency.penalty });
  }

  // 2. Good fits: not thumbed down, not dismissed, not already queued.
  const since = addDays(today, -FIT_DAYS);
  for (const m of input.matches) {
    if (m.status !== "new" || m.rating < 0 || m.shownOn < since) continue;
    // The years its posting asked for ride in its facts (missing: not known, judged by title alone).
    const asked = m.fitFacts?.years;
    const level = levelFit({ title: m.title, yearsMin: asked ?? null }, prefs);
    if (level.fit === "above") continue;
    if (!claim(keys(m.url, m.company, m.title))) continue;
    const t = jobTerms(m.title, level.years, asked === null && level.fit === "check", m.postedAt, today, input.stage);
    const agency = agencyTerms(m.company);
    const why = [...(input.perfect.has(m.id) ? ["you marked it a Perfect fit"] : []), ...t.why, ...agency.why];
    add({ id: m.id, source: "fit", title: m.title, company: m.company, url: m.url, place: m.location || null, pay: /\$\s?\d/.test(m.payText) ? m.payText : null, level: null, years: level.years, postedAt: m.postedAt, from: m.source, kitId: null, matchId: m.id, fingerprint: null, role: m.role, why, fit: judge(m.fitFacts, rules, { title: m.title, company: m.company, skills: m.skills ?? [] }), rating: m.rating, base: m.score + t.score + (input.perfect.has(m.id) ? 100 : 0) - agency.penalty });
  }

  // 3. Market: seen this week, in your target roles, at your level.
  for (const p of input.postings) {
    // The same "this week" as the Market tabs and the funnel (techMarket.ts isActive).
    if (!isActive(p, today)) continue;
    const role = roleFor(p.title, [...roles]);
    const level = levelFit(p, prefs);
    if (!role || level.fit === "above" || level.fit === "below") continue;
    if (!claim(keys(p.url, p.company, p.title))) continue;
    const agency = agencyTerms(p.company);
    const t = jobTerms(p.title, p.yearsMin ?? null, level.fit === "check", p.postedAt, today, input.stage);
    add({ id: p.fingerprint, source: "market", title: p.title, company: p.company, url: p.url, place: p.mode === "remote" ? "Remote" : p.city ? `${p.city}, UT` : null, pay: payOf(p), level: p.seniority === "unstated" ? null : p.seniority, years: p.yearsMin ?? null, postedAt: p.postedAt, from: p.sources[0] ?? "Market", kitId: null, matchId: null, fingerprint: p.fingerprint, role: role.name, why: [...t.why, ...agency.why], fit: judge(p.fitFacts, rules, { title: p.title, company: p.company, skills: p.skills }), base: MARKET_BASE + t.score - agency.penalty });
  }

  const kept = all.filter((j) => !j.fit.hidden);
  const jobs = kept.sort((a, b) => b.score - a.score || (b.postedAt ?? "").localeCompare(a.postedAt ?? "") || a.title.localeCompare(b.title)).slice(0, TOP_TEN);
  const hiddenBy: Record<string, number> = {};
  for (const j of all) if (j.fit.hidden && j.fit.reasons[0]) hiddenBy[j.fit.reasons[0]] = (hiddenBy[j.fit.reasons[0]] ?? 0) + 1;
  return { jobs, pool: kept.length, hidden: all.length - kept.length, hiddenBy };
}

/** A Top 10 job as a Plan task: "Apply to {title} at {company}". The same job is never on the Plan twice. */
export const topJobTask = (j: Pick<TopJob, "title" | "company">, today: LocalDate) => planTask(`Apply to ${j.title} at ${j.company}`, "From your Top 10 on Apply.", today);

/** A posting's years onto its facts: null only when the posting has skills (it was read and states none). */
function withYears(f: FitFacts, p: Pick<TechPosting, "yearsMin" | "skills">): FitFacts {
  const years = p.yearsMin ?? (p.skills.length ? null : undefined);
  return years === undefined ? f : { ...f, years };
}

/**
 * A Market posting as a Good fit, so you can thumb it into your queue. Its key is the posting's
 * fingerprint: adding it twice finds the first.
 */
export function matchFromPosting(p: TechPosting, role: string, today: LocalDate): Omit<JobMatch, "id" | "createdAt"> {
  return {
    key: `market:${p.fingerprint}`,
    title: p.title.slice(0, 200),
    company: p.company.slice(0, 160),
    url: p.url,
    source: `Market · ${p.sources[0] ?? "posting"}`.slice(0, 80),
    location: p.mode === "remote" ? "Remote" : p.city ? `${p.city}, UT` : "",
    role: role.slice(0, 80),
    payText: payOf(p) ?? "salary not listed",
    postedAt: p.postedAt,
    score: MARKET_BASE,
    shownOn: today,
    shownSlot: "market",
    rating: 0,
    status: "new",
    skills: p.skills.slice(0, 30),
    fitFacts: p.fitFacts ? withYears(p.fitFacts, p) : null,
  };
}
