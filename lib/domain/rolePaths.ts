// The Career Map by target role (owner's design, 29 Nov 2026): one career path per role on Target
// Roles, in your order, built from the postings that match the role's titles at every level.
//
//   ladder    Junior -> Mid -> Senior -> Staff and lead, each with the real titles employers use,
//             jobs, pay, years asked, skills (and the ones new at that level) and who hires
//   manager   the people-manager branch (Manager -> Director), when the data has one
//   ways in   roles whose entry-level postings ask for the most similar skills
//   leads to  roles whose senior postings build on this role's senior skills and pay at least as much
//   you       which of each level's most asked skills you have (Growth), and which are missing
//
// "Ways in" and "leads to" come from skill overlap in postings, not from people's real moves:
// postings say what each level asks for, not who moved where. The page says so.
//
// Pure: postings in, paths out. No I/O.

import { z } from "zod";
import { addDays } from "./dates";
import { RUNG_LABEL, RUNGS, rungFor, rungOf, type Below, type Rung, type RungLevel } from "./careerMap";
import { capPerCompany } from "./marketSnapshot";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

/** The role paths read every posting seen in this many days: thin roles need the longer window. */
export const ROLE_DAYS = 180;
/** Below this many postings a role's path is marked thin. */
export const THIN_ROLE = 30;
/** At most this many neighbors each way. */
export const NEIGHBORS_SHOWN = 3;
/** Below this skill similarity a role is not called a way in or a next step. */
export const MIN_SIMILARITY = 0.35;

/**
 * Roles next to your target roles that people often pass through. Matched by title in the same
 * postings. A neighbor that is also one of your target roles is skipped (your role is used instead).
 */
export const NEIGHBOR_ROLES: readonly { name: string; re: RegExp }[] = [
  { name: "Technical Support Engineer", re: /\b(technical support|support engineer|application support|product support)\b/ },
  { name: "Customer Success Engineer", re: /\b(customer success engineer|technical account manager|customer engineer)\b/ },
  { name: "Integration Engineer", re: /\bintegrations? (engineer|developer|specialist)\b/ },
  { name: "Data Analyst", re: /\b(data analyst|business intelligence analyst|bi analyst|analytics engineer)\b/ },
  { name: "QA Engineer", re: /\b(qa engineer|quality assurance engineer|test automation engineer|sdet)\b/ },
  { name: "DevOps Engineer", re: /\b(devops|site reliability|sre|platform engineer)\b/ },
  { name: "Data Engineer", re: /\bdata engineer\b/ },
  { name: "Solutions Architect", re: /\bsolutions? architect\b/ },
  { name: "AI Engineer", re: /\b(ai|ml|machine learning|llm) engineer\b/ },
  { name: "Engineering Manager", re: /\b(engineering manager|manager,? (software )?engineering|head of engineering)\b/ },
  { name: "Technical Product Manager", re: /\b(technical product manager|product manager,? technical|ai product manager)\b/ },
];

const norm = (s: string) => ` ${s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9+]+/g, " ").trim()} `;
const NOT_A_ROLE = / (intern|internship|recruiter|teacher|instructor|tutor|account executive|sales representative) /;

/**
 * The target role a title belongs to, at any level (unlike the Apply matcher, which skips senior
 * titles on purpose). The longest matching title phrase wins; "solutions engineer" also matches
 * "Solutions Engineering" in a manager's title. Software Engineer, the generic role, comes last.
 */
export function ladderRole(title: string, roles: readonly TargetRole[]): TargetRole | null {
  const t = norm(title);
  if (NOT_A_ROLE.test(t)) return null;
  const words = t.trim().split(" ");
  // The phrase's words in order, other words allowed between ("forward deployed software engineer"),
  // and a final "engineer" also matching "engineering" (a manager's title).
  const inOrder = (phrase: string) => {
    const want = phrase.trim().split(" ");
    let i = 0;
    for (const w of words) if (i < want.length && (w === want[i] || (i === want.length - 1 && w === `${want[i]}ing`))) i++;
    return i === want.length;
  };
  const score = (r: TargetRole) => {
    if (r.exclude?.some((x) => t.includes(norm(x)))) return 0;
    return Math.max(0, ...[r.name, ...r.titles].map((p) => norm(p)).filter(inOrder).map((p) => p.length));
  };
  const generic = (r: TargetRole) => norm(r.name) === " software engineer ";
  const pick = (list: readonly TargetRole[]) => list.reduce<TargetRole | null>((top, r) => (score(r) > (top ? score(top) : 0) ? r : top), null);
  return pick(roles.filter((r) => !generic(r))) ?? pick(roles.filter(generic));
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2);
};
const payOf = (ps: readonly TechPosting[]) => ps.flatMap((p) => (p.payMin !== null && p.payMax !== null ? [(p.payMin + p.payMax) / 2] : []));
const cleanTitle = (t: string) => t.replace(/\s+/g, " ").replace(/\s*[|(].*$/, "").trim().slice(0, 80);

/** The most common titles in a set of postings, as written by employers. */
export function topTitles(ps: readonly TechPosting[], k = 3): { name: string; n: number }[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const p of ps) {
    const name = cleanTitle(p.title);
    if (!name) continue;
    const key = name.toLowerCase();
    const c = counts.get(key) ?? { name, n: 0 };
    c.n++;
    counts.set(key, c);
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, k);
}

/** How often each skill is asked for in a set of postings (those with a description). */
export function skillShares(ps: readonly TechPosting[]): { shares: Map<string, number>; base: number } {
  const withText = ps.filter((p) => p.skills.length > 0);
  const counts = new Map<string, number>();
  for (const p of withText) for (const s of new Set(p.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);
  return { shares: new Map([...counts].map(([k, n]) => [k, n / Math.max(1, withText.length)])), base: withText.length };
}

/** Cosine similarity of two skill-share vectors, 0 to 1. */
export function similarity(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    dot += v * (b.get(k) ?? 0);
  }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

const Neighbor = z.object({ name: z.string().max(80), similarity: z.number().min(0).max(1), jobs: z.number().int().min(0), payMedian: z.number().nullable(), target: z.boolean() });
export type Neighbor = z.infer<typeof Neighbor>;

const Titles = z.array(z.object({ name: z.string().max(80), n: z.number().int().min(0) })).max(3);
const Coverage = z.object({ have: z.array(z.string().max(80)).max(8), missing: z.array(z.string().max(80)).max(8) });

export const RolePathSchema = z.object({
  role: z.string().max(80),
  jobs: z.number().int().min(0),
  thin: z.boolean(),
  /** Postings with no level in the title and no years asked: counted in the role, on no rung. */
  unstated: z.number().int().min(0),
  rungs: z.array(
    z.object({
      level: z.enum(RUNGS),
      jobs: z.number().int().min(0),
      payMedian: z.number().nullable(),
      payN: z.number().int().min(0),
      yearsMedian: z.number().nullable(),
      skills: z.array(z.object({ name: z.string().max(80), share: z.number() })).max(6),
      newSkills: z.array(z.object({ name: z.string().max(80), share: z.number(), before: z.number() })).max(4),
      companies: z.array(z.string().max(80)).max(3),
      titles: Titles,
      small: z.boolean(),
      you: Coverage,
    }),
  ),
  manager: z.object({ jobs: z.number().int().min(0), payMedian: z.number().nullable(), yearsMedian: z.number().nullable(), titles: Titles }).nullable(),
  waysIn: z.array(Neighbor).max(NEIGHBORS_SHOWN),
  leadsTo: z.array(Neighbor).max(NEIGHBORS_SHOWN),
  /** A short account of the path: the model's when it passed the check, else the rules'. */
  story: z.object({ text: z.string().max(700), writer: z.enum(["model", "rules"]) }),
});
export type RolePath = z.infer<typeof RolePathSchema>;
export type RoleRung = RolePath["rungs"][number];

const usdK = (n: number) => `$${Math.round(n / 1000)}k`;

/** The rules' account of a path, from its facts only. */
export function rulesStory(p: Omit<RolePath, "story">): string {
  const busiest = [...p.rungs].sort((a, b) => b.jobs - a.jobs)[0];
  const parts: string[] = [];
  if (busiest && busiest.jobs > 0) parts.push(`Most ${p.role} postings are ${RUNG_LABEL[busiest.level]} level (${busiest.jobs} of ${p.jobs}).`);
  const entry = p.rungs.find((r) => r.level === "junior");
  if (entry && entry.jobs > 0) parts.push(`${entry.jobs} entry-level postings${entry.payMedian ? `, median ${usdK(entry.payMedian)}` : ""}.`);
  else parts.push("Few postings hire at entry level, so a way in through a neighboring role is common.");
  if (p.waysIn[0]) parts.push(`Closest way in: ${p.waysIn[0].name}.`);
  const senior = p.rungs.find((r) => r.level === "senior");
  if (senior?.yearsMedian) parts.push(`Senior postings ask a median of ${senior.yearsMedian} years${senior.payMedian ? ` and pay a median ${usdK(senior.payMedian)}` : ""}.`);
  if (p.manager && p.manager.jobs > 0) parts.push(`A manager track exists (${p.manager.jobs} postings).`);
  if (p.leadsTo[0]) parts.push(`It leads naturally to ${p.leadsTo[0].name}.`);
  return parts.join(" ").slice(0, 700);
}

/** The facts the model may use for a role's story: every number it may write. */
export function roleFacts(p: RolePath): string[] {
  const out = [`${p.role}: ${p.jobs} postings in ${ROLE_DAYS} days${p.thin ? " (thin data)" : ""}`];
  for (const r of p.rungs) {
    if (!r.jobs) continue;
    out.push(`${RUNG_LABEL[r.level]}: ${r.jobs} postings${r.payMedian ? `, median pay ${usdK(r.payMedian)}` : ""}${r.yearsMedian ? `, median ${r.yearsMedian} years asked` : ""}; titles ${r.titles.map((t) => t.name).join(", ")}; skills ${r.skills.map((s) => s.name).join(", ")}`);
  }
  if (p.manager?.jobs) out.push(`Manager track: ${p.manager.jobs} postings${p.manager.payMedian ? `, median pay ${usdK(p.manager.payMedian)}` : ""}; titles ${p.manager.titles.map((t) => t.name).join(", ")}`);
  if (p.waysIn.length) out.push(`Ways in by shared skills: ${p.waysIn.map((n) => `${n.name} (${Math.round(n.similarity * 100)}% similar)`).join(", ")}`);
  if (p.leadsTo.length) out.push(`Leads to by shared skills: ${p.leadsTo.map((n) => `${n.name} (${Math.round(n.similarity * 100)}% similar)`).join(", ")}`);
  return out;
}

/** Number-like tokens, normalized, so a story can be checked against its facts. */
const numbersIn = (s: string) => [...s.matchAll(/\$?\d[\d,]*(?:\.\d+)?\s?(?:k|%)?/gi)].map((m) => m[0].replace(/[$,\s]/g, "").toLowerCase());

/** A model's story is kept when it is plain text and every number in it appears in the facts. */
export function checkStory(text: string, facts: readonly string[]): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 40 || t.length > 700 || /https?:|www\.|[<>*#`[\]]/.test(t)) return null;
  const allowed = new Set(facts.flatMap(numbersIn));
  return numbersIn(t).every((n) => allowed.has(n)) ? t : null;
}

const entryOf = (p: TechPosting) => {
  const r = rungFor(p);
  return r ? r.level === "junior" || r.level === "mid" : (p.yearsMin ?? 99) <= 3;
};
const seniorOf = (p: TechPosting) => p.seniority === "manager" || ["senior", "staff+"].includes(rungFor(p)?.level ?? "");

/**
 * Every target role's path, in your order. `mySkills` are the skills you marked on Growth.
 * Neighbors are drawn from your other target roles and NEIGHBOR_ROLES.
 */
export function buildRolePaths(input: { postings: readonly TechPosting[]; roles: readonly TargetRole[]; day: LocalDate; mySkills: readonly string[]; companyCap?: number }): RolePath[] {
  const from = addDays(input.day, -(ROLE_DAYS - 1));
  const seen = input.postings.filter((p) => p.lastSeen >= from && p.firstSeen <= input.day);
  const mine = new Set(input.mySkills.map((s) => s.toLowerCase()));
  const byRole = new Map<string, TechPosting[]>(input.roles.map((r) => [r.name, []]));
  for (const p of seen) {
    const r = ladderRole(p.title, input.roles);
    if (r) byRole.get(r.name)!.push(p);
  }
  // Candidate neighbors: your other roles, then the fixed list (minus any that are your roles).
  const targetNames = new Set(input.roles.map((r) => r.name.toLowerCase()));
  const neighborPools = [
    ...input.roles.map((r) => ({ name: r.name, ps: byRole.get(r.name) ?? [], target: true })),
    ...NEIGHBOR_ROLES.filter((n) => !targetNames.has(n.name.toLowerCase())).map((n) => ({ name: n.name, ps: seen.filter((p) => !ladderRole(p.title, input.roles) && n.re.test(p.title.toLowerCase())), target: false })),
  ];
  const near = (self: string, mine: Map<string, number>, pick: (p: TechPosting) => boolean, payFloor: number | null): Neighbor[] =>
    neighborPools
      .filter((n) => n.name !== self)
      .map((n) => {
        const ps = n.ps.filter(pick);
        const s = skillShares(ps);
        const pay = median(payOf(capPerCompany(ps, input.companyCap)));
        return { name: n.name, similarity: Math.round(similarity(mine, s.shares) * 100) / 100, jobs: ps.length, payMedian: pay, target: n.target, base: s.base };
      })
      .filter((n) => n.base >= 5 && n.similarity >= MIN_SIMILARITY && (payFloor === null || n.payMedian === null || n.payMedian >= payFloor * 0.95))
      .sort((a, b) => b.similarity - a.similarity || b.jobs - a.jobs)
      .slice(0, NEIGHBORS_SHOWN)
      .map(({ base: _b, ...n }) => n);

  return input.roles.map((role) => {
    const ps = byRole.get(role.name) ?? [];
    let below: Below | null = null;
    const rungs = RUNGS.map((level: RungLevel) => {
      const at = ps.filter((p) => p.seniority !== "manager" && rungFor(p)?.level === level);
      const { rung, full }: { rung: Rung; full: Below } = rungOf(level, at, below, input.companyCap);
      below = full;
      const top = rung.skills.slice(0, 6);
      return {
        level,
        jobs: rung.jobs,
        payMedian: rung.payMedian,
        payN: rung.payN,
        yearsMedian: rung.yearsMedian,
        skills: top.map((s) => ({ name: s.name, share: s.share })),
        newSkills: rung.newSkills,
        companies: rung.companies.slice(0, 3).map((c) => c.name),
        titles: topTitles(at),
        small: rung.small,
        you: { have: top.filter((s) => mine.has(s.name.toLowerCase())).map((s) => s.name), missing: top.filter((s) => !mine.has(s.name.toLowerCase())).map((s) => s.name) },
      };
    });
    const mgr = ps.filter((p) => p.seniority === "manager");
    const entry = skillShares(ps.filter(entryOf));
    const senior = skillShares(ps.filter(seniorOf));
    const seniorPay = rungs.find((r) => r.level === "senior")?.payMedian ?? null;
    const base: Omit<RolePath, "story"> = {
      role: role.name,
      jobs: ps.length,
      thin: ps.length < THIN_ROLE,
      unstated: ps.filter((p) => p.seniority !== "manager" && rungFor(p) === null).length,
      rungs,
      manager: mgr.length ? { jobs: mgr.length, payMedian: median(payOf(capPerCompany(mgr, input.companyCap))), yearsMedian: median(mgr.flatMap((p) => (p.yearsMin ? [p.yearsMin] : []))), titles: topTitles(mgr) } : null,
      waysIn: entry.base >= 3 ? near(role.name, entry.shares, entryOf, null) : [],
      leadsTo: senior.base >= 3 ? near(role.name, senior.shares, seniorOf, seniorPay) : [],
    };
    return { ...base, story: { text: rulesStory(base), writer: "rules" as const } };
  });
}

/** The stored role paths of a snapshot, keeping only those that parse. */
export function parseRolePaths(data: unknown): RolePath[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((d) => {
    const p = RolePathSchema.safeParse(d);
    return p.success ? [p.data] : [];
  });
}

/** A rung's coverage against the skills you have now (they change between weekly snapshots). */
export function coverageNow(skills: readonly { name: string }[], mySkills: readonly string[]): { have: string[]; missing: string[] } {
  const mine = new Set(mySkills.map((s) => s.toLowerCase()));
  return { have: skills.filter((s) => mine.has(s.name.toLowerCase())).map((s) => s.name), missing: skills.filter((s) => !mine.has(s.name.toLowerCase())).map((s) => s.name) };
}

/** The comparison row for a role: what you would weigh first. */
export function roleSummary(p: RolePath): { role: string; jobs: number; entryJobs: number; entryPay: number | null; seniorPay: number | null; yearsToSenior: number | null; thin: boolean } {
  const r = (l: RungLevel) => p.rungs.find((x) => x.level === l);
  return { role: p.role, jobs: p.jobs, entryJobs: r("junior")?.jobs ?? 0, entryPay: r("junior")?.payMedian ?? null, seniorPay: r("senior")?.payMedian ?? null, yearsToSenior: r("senior")?.yearsMedian ?? null, thin: p.thin };
}
