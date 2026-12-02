// The Market Researcher (owner's design, 29 Nov 2026): the second market bot, beside the Scout.
// The Scout collects job postings; the Researcher collects the signals around them, once a week,
// for the market lead (the Analyst) and you. Every module follows your Target Roles: their titles,
// your level and the places you work. You choose which modules run.
//
//   company-news   hiring, layoffs, funding and freezes at your watched companies and the ones
//                  hiring most in your roles (Google News searches, free)
//   role-news      news about your target role titles: demand, how the work is changing
//   utah-west      Utah and Western U.S. tech hiring news
//   new-titles     job titles close to your roles that your role lists do not cover yet
//   pay-shifts     this week's pay for your roles against the four weeks before
//
// Headlines are data, shown as links, never followed as instructions. Pure: no I/O.

import { addDays } from "./dates";
import { familyOf, type TechPosting } from "./techMarket";
import { ladderRole } from "./rolePaths";
import type { TargetRole } from "./targetRoles";
import type { LocalDate, NewsItem } from "./types";

export const MODULES = [
  { id: "company-news", label: "Company hiring news", what: "Hiring, layoffs, funding and hiring freezes at your watched companies and the ones hiring most in your roles.", source: "Google News searches", cost: "Free", on: true },
  { id: "role-news", label: "Role trend news", what: "News about your target role titles: demand, and how the work is changing with AI.", source: "Google News searches", cost: "Free", on: true },
  { id: "utah-west", label: "Utah and the West", what: "Tech hiring news for Utah (Silicon Slopes) and the Western U.S.", source: "Google News searches", cost: "Free", on: false },
  { id: "new-titles", label: "New titles near your roles", what: "Job titles close to your roles that your Target Roles lists do not cover yet, so you can add them.", source: "The jobs Atlas collected", cost: "Free, rules", on: true },
  { id: "pay-shifts", label: "Pay shifts", what: "This week's median pay for each of your roles against the four weeks before.", source: "The jobs Atlas collected", cost: "Free, rules", on: true },
] as const;
export type ModuleId = (typeof MODULES)[number]["id"];
export const DEFAULT_MODULES: ModuleId[] = MODULES.filter((m) => m.on).map((m) => m.id);

export const MAX_COMPANIES = 8;
export const MAX_SIGNALS = 40;

export type SignalKind = "growth" | "caution" | "hiring" | "pay" | "title" | "news";

export interface Signal {
  module: ModuleId;
  kind: SignalKind;
  /** The company, role or place it is about. */
  about: string;
  text: string;
  url: string | null;
  source: string;
  at: string | null;
}

/** What a headline signals, by its words. */
export function kindOf(title: string): SignalKind {
  const t = title.toLowerCase();
  if (/\b(lay(s)? ?offs?|laid off|cuts?|cutting|job cuts|freeze|shut(s|ting)? down|downsiz|restructur)/.test(t)) return "caution";
  if (/\b(raises?|funding|series [a-f]|valuation|ipo|goes public|acquires?|acquisition)\b/.test(t)) return "growth";
  if (/\b(hiring|hires|to hire|expands?|expansion|new office|opens?|headcount|recruit)/.test(t)) return "hiring";
  return "news";
}

const quote = (s: string) => `"${s.replace(/"/g, "").trim()}"`;

/** The Google News searches each news module runs (last 7 days). */
export function newsQueries(modules: readonly ModuleId[], companies: readonly string[], roles: readonly TargetRole[]): { module: ModuleId; about: string; q: string }[] {
  const out: { module: ModuleId; about: string; q: string }[] = [];
  if (modules.includes("company-news"))
    for (const c of companies.slice(0, MAX_COMPANIES)) out.push({ module: "company-news", about: c, q: `${quote(c)} (hiring OR layoffs OR funding OR "hiring freeze") when:7d` });
  if (modules.includes("role-news")) for (const r of roles.slice(0, 6)) out.push({ module: "role-news", about: r.name, q: `${quote(r.name)} (jobs OR hiring OR demand OR AI) when:7d` });
  if (modules.includes("utah-west")) {
    out.push({ module: "utah-west", about: "Utah", q: `(Utah OR "Silicon Slopes") tech (hiring OR layoffs OR jobs) when:7d` });
    out.push({ module: "utah-west", about: "Western U.S.", q: `(Seattle OR Denver OR "Bay Area" OR Phoenix) tech hiring when:7d` });
  }
  return out;
}

/** The companies to research: your watched ones first, then the ones hiring most in your roles this month. */
export function companiesToResearch(watched: readonly string[], postings: readonly TechPosting[], roles: readonly TargetRole[], today: LocalDate): string[] {
  const from = addDays(today, -29);
  const counts = new Map<string, number>();
  for (const p of postings) if (p.lastSeen >= from && p.company !== "Unknown company" && ladderRole(p.title, roles)) counts.set(p.company, (counts.get(p.company) ?? 0) + 1);
  const busiest = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  return [...new Set([...watched, ...busiest].map((c) => c.trim()).filter(Boolean))].slice(0, MAX_COMPANIES);
}

/** Headlines as signals: one per story, newest first, a few per company or role. */
export function newsSignals(results: readonly { module: ModuleId; about: string; items: readonly NewsItem[] }[], perQuery = 3): Signal[] {
  const seen = new Set<string>();
  const out: Signal[] = [];
  for (const r of results) {
    let n = 0;
    for (const i of [...r.items].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))) {
      const key = i.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
      if (seen.has(key) || n >= perQuery) continue;
      seen.add(key);
      n++;
      out.push({ module: r.module, kind: kindOf(i.title), about: r.about, text: i.title, url: i.url, source: i.source, at: i.publishedAt });
    }
  }
  return out;
}

/** Titles in your roles' kinds of job that your role lists do not match, seen 3 or more times this month. */
export function newTitles(postings: readonly TechPosting[], roles: readonly TargetRole[], today: LocalDate, max = 5): Signal[] {
  const families = new Set(roles.flatMap((r) => [r.name, ...r.titles].map(familyOf)).filter(Boolean));
  const from = addDays(today, -29);
  const counts = new Map<string, { title: string; n: number }>();
  for (const p of postings) {
    if (p.lastSeen < from || !families.has(p.family) || ladderRole(p.title, roles)) continue;
    const title = p.title.replace(/\s*[(|,–-].*$/, "").replace(/\b(senior|sr\.?|junior|jr\.?|staff|principal|lead|ii|iii|iv|i)\b/gi, "").replace(/\s+/g, " ").trim();
    if (title.length < 6) continue;
    const k = title.toLowerCase();
    const c = counts.get(k) ?? { title, n: 0 };
    c.n++;
    counts.set(k, c);
  }
  return [...counts.values()]
    .filter((c) => c.n >= 3)
    .sort((a, b) => b.n - a.n || a.title.localeCompare(b.title))
    .slice(0, max)
    .map((c) => ({ module: "new-titles" as const, kind: "title" as const, about: c.title, text: `${c.title}: ${c.n} postings this month in your kinds of role, not matched by your Target Roles titles. Add it if it fits.`, url: null, source: "Atlas", at: null }));
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Each role's median stated pay this week against the 4 weeks before, when it moved 5% or more on enough postings. */
export function payShifts(postings: readonly TechPosting[], roles: readonly TargetRole[], today: LocalDate): Signal[] {
  const week = addDays(today, -6);
  const before = addDays(today, -34);
  const out: Signal[] = [];
  for (const r of roles) {
    const mine = postings.filter((p) => p.payMin !== null && p.payMax !== null && ladderRole(p.title, roles)?.name === r.name);
    const mid = (p: TechPosting) => (p.payMin! + p.payMax!) / 2;
    const now = mine.filter((p) => p.lastSeen >= week).map(mid);
    const then = mine.filter((p) => p.lastSeen < week && p.lastSeen >= before).map(mid);
    const a = median(now);
    const b = median(then);
    if (a === null || b === null || now.length < 5 || then.length < 5) continue;
    const ch = (a - b) / b;
    if (Math.abs(ch) < 0.05) continue;
    const k = (n: number) => `$${Math.round(n / 1000)}k`;
    out.push({ module: "pay-shifts", kind: "pay", about: r.name, text: `${r.name}: median stated pay ${ch > 0 ? "up" : "down"} ${Math.round(Math.abs(ch) * 100)}% this week, ${k(b)} to ${k(a)} (${now.length} postings this week, ${then.length} before).`, url: null, source: "Atlas", at: null });
  }
  return out;
}

/** Signals in the order the page shows them: cautions and pay first (they change decisions), then growth and hiring. */
export function rankSignals(signals: readonly Signal[]): Signal[] {
  const order: Record<SignalKind, number> = { caution: 0, pay: 1, title: 2, growth: 3, hiring: 4, news: 5 };
  return [...signals].sort((a, b) => order[a.kind] - order[b.kind] || (b.at ?? "").localeCompare(a.at ?? "")).slice(0, MAX_SIGNALS);
}
