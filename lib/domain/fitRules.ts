// Fit rules (owner's request, 30 Nov 2026): Tyler picks, per item, Must have, Prefer, Prefer to
// avoid or Never across five areas (operating system, cloud, CRM, industry, language), and every
// place Atlas proposes a job uses the same answer: Good fits, the Top 10, the brief, Market, the
// memo and the Mentor (docs/superpowers/specs/2026-11-30-fit-rules-and-top-ten-design.md).
//
//   detect   what a posting names in each area: run once, when a job is found, and stored
//   judge    that against your rules: run when a job is shown, so a rule change takes effect at once
//
// Rules only, no model: one call per posting is past the free tier. Each area has its own term
// lists, separate from skills.ts, whose groups mix items (HubSpot is a term of Salesforce there).
//
// Not doing: no AI labels, nothing dismissed or deleted (hidden jobs stay stored and come back
// when a rule changes), no rule ever applied without a tag saying which one. Pure; no I/O.

import { z } from "zod";
import { SKILLS } from "./skills";
import type { Settings } from "./types";

export const FIT_AREAS = ["os", "cloud", "crm", "industry", "language"] as const;
export type FitArea = (typeof FIT_AREAS)[number];
export const FIT_AREA_LABEL: Record<FitArea, string> = { os: "Operating system", cloud: "Cloud", crm: "CRM", industry: "Industry", language: "Language" };

export const FIT_LEVELS = ["must", "prefer", "avoid", "never"] as const;
export type FitLevel = (typeof FIT_LEVELS)[number];
export const FIT_LEVEL_LABEL: Record<FitLevel, string> = { must: "Must have", prefer: "Prefer", avoid: "Prefer to avoid", never: "Never" };

/** Score changes per item a posting names: Prefer up, Prefer to avoid down. */
export const PREFER_BONUS = 10;
export const AVOID_PENALTY = 15;

interface Item {
  name: string;
  /** Lowercase phrases, matched as whole words. */
  terms: string[];
}

export const FIT_CATALOG: Record<FitArea, Item[]> = {
  // OS phrases only: "window" and "mac" alone are everyday words (a window of time, a MAC address).
  os: [
    { name: "Mac", terms: ["macos", "mac os", "os x", "macbook", "macbooks", "jamf"] },
    { name: "Windows", terms: ["windows server", "windows 10", "windows 11", "microsoft windows", "windows os", "active directory", "powershell", ".net framework", "intune", "sccm"] },
    { name: "Linux", terms: ["linux", "ubuntu", "rhel", "red hat", "centos", "debian"] },
  ],
  cloud: [
    { name: "AWS", terms: ["aws", "amazon web services"] },
    { name: "Google Cloud", terms: ["gcp", "google cloud", "google cloud platform"] },
    { name: "Azure", terms: ["azure", "microsoft azure"] },
  ],
  // No bare "apex": Apex Systems is a staffing agency.
  crm: [
    { name: "HubSpot", terms: ["hubspot"] },
    { name: "Salesforce", terms: ["salesforce", "sfdc", "sales cloud", "service cloud", "salesforce apex"] },
    { name: "Dynamics 365", terms: ["dynamics 365", "dynamics crm", "microsoft dynamics"] },
    { name: "Zoho", terms: ["zoho"] },
    { name: "Pipedrive", terms: ["pipedrive"] },
  ],
  // No bare "university": "a university degree" is in most postings.
  industry: [
    { name: "Healthcare", terms: ["patient", "patients", "clinical", "hospital", "hospitals", "ehr", "hipaa", "epic systems", "healthcare"] },
    { name: "Finance", terms: ["bank", "banking", "lending", "fintech", "credit union", "mortgage"] },
    { name: "Government", terms: ["security clearance", "federal agency", "public sector"] },
    { name: "Education", terms: ["k-12", "edtech", "school district"] },
    { name: "Retail", terms: ["retail", "e-commerce", "ecommerce"] },
    { name: "Gaming", terms: ["game studio", "video game", "gaming"] },
    { name: "Crypto", terms: ["crypto", "blockchain", "web3"] },
  ],
  language: SKILLS.filter((s) => s.group === "Languages").map((s) => ({ name: s.name, terms: s.terms })),
};

/** Employers whose industry their postings rarely say, lowercase. */
export const INDUSTRY_BY_EMPLOYER: Record<string, string> = {
  "intermountain health": "Healthcare",
  "university of utah health": "Healthcare",
  "select health": "Healthcare",
  "nuvectra": "Healthcare",
  "zions bancorporation": "Finance",
  "goldman sachs": "Finance",
};

export interface FitFacts {
  v: 1;
  areas: Record<FitArea, { name: string; alongside: boolean }[]>;
  /**
   * The years the posting asks for, so the match is judged for level like any other job.
   * A number: asked. null: the posting was read and states none. Missing: not known (older
   * rows, title-only reads). judge() never reads it.
   */
  years?: number | null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const termRe = (terms: string[]) => new RegExp(`(^|[^a-z0-9])(${terms.map(esc).join("|")})(?=[^a-z0-9]|$)`, "g");
const PATTERNS = Object.fromEntries(FIT_AREAS.map((a) => [a, FIT_CATALOG[a].map((i) => ({ name: i.name, re: termRe(i.terms) }))])) as Record<FitArea, { name: string; re: RegExp }[]>;

/** "A or B", "A/B", "A, B": listed as alternatives when only this joins them. */
const JOINER = /^\s*(?:,\s*(?:or\s+)?|\/|or|and\/or)\s*$/;
const ALONGSIDE_GAP = 40;

/** What a posting names in each area. Industry also comes from the employer. */
export function detect(title: string, text: string, company: string): FitFacts {
  const t = ` ${`${title}\n${text}`.toLowerCase()} `;
  const areas = {} as FitFacts["areas"];
  for (const area of FIT_AREAS) {
    const hits: { name: string; spans: [number, number][] }[] = [];
    for (const p of PATTERNS[area]) {
      const spans: [number, number][] = [];
      for (const m of t.matchAll(p.re)) {
        const start = m.index + m[1]!.length;
        spans.push([start, start + m[2]!.length]);
      }
      if (spans.length) hits.push({ name: p.name, spans });
    }
    const near = (a: [number, number], b: [number, number]) => {
      const [x, y] = a[0] < b[0] ? [a, b] : [b, a];
      const gap = t.slice(x[1], y[0]);
      return gap.length <= ALONGSIDE_GAP && JOINER.test(gap);
    };
    areas[area] = hits.map((h) => ({ name: h.name, alongside: hits.some((o) => o !== h && h.spans.some((s) => o.spans.some((os) => near(s, os)))) }));
  }
  const employer = INDUSTRY_BY_EMPLOYER[company.trim().toLowerCase()];
  if (employer && !areas.industry.some((i) => i.name === employer)) areas.industry.unshift({ name: employer, alongside: false });
  return { v: 1, areas };
}

// ---------------------------------------------------------------------------
// Your rules

const ItemRules = z.record(z.string().min(1).max(40), z.enum(FIT_LEVELS));
export const FitRules = z.partialRecord(z.enum(FIT_AREAS), ItemRules);
export type FitRulesT = z.infer<typeof FitRules>;

export const DEFAULT_FIT_RULES: FitRulesT = {
  os: { Mac: "must", Windows: "never" },
  cloud: { AWS: "prefer", "Google Cloud": "prefer", Azure: "never" },
  crm: { HubSpot: "prefer", Salesforce: "never" },
  industry: { Healthcare: "avoid" },
  language: { TypeScript: "prefer", Python: "prefer" },
};

export type FitTone = FitLevel | "none";

export interface FitTag {
  area: FitArea;
  items: { name: string; tone: FitTone }[];
  /** False when the posting names nothing in this area. */
  listed: boolean;
  /** False when judged from the title and skills only (no stored facts). */
  checked: boolean;
}

export interface FitJudgement {
  hidden: boolean;
  /** Why it is hidden or ranked lower, as "CRM: Salesforce (Never)". */
  reasons: string[];
  adjust: number;
  tags: FitTag[];
}

/**
 * A job against your rules. Never hides, unless the item is only listed beside one you allow
 * ("AWS or Azure"), then it ranks lower instead. Must have hides only when the area is listed and
 * none of your must-haves are in it. Prefer +10, Prefer to avoid −15, per item named. `job` gives
 * the employer (for its industry) and, when no facts were stored, the title and skills to read.
 */
export function judge(facts: FitFacts | null | undefined, rules: FitRulesT, job?: { title: string; company: string; skills: readonly string[] }): FitJudgement {
  const checked = !!facts;
  const f: FitFacts = facts ? { ...facts, areas: { ...facts.areas } } : detect(job?.title ?? "", (job?.skills ?? []).join(", "), "");
  // The employer's industry is applied here, not stored: a feed reads a posting without its company.
  const employer = job?.company ? INDUSTRY_BY_EMPLOYER[job.company.trim().toLowerCase()] : undefined;
  if (employer && !f.areas.industry.some((i) => i.name === employer)) f.areas = { ...f.areas, industry: [{ name: employer, alongside: false }, ...f.areas.industry] };
  let hidden = false;
  let adjust = 0;
  const reasons: string[] = [];
  const tags: FitTag[] = [];
  for (const area of FIT_AREAS) {
    const mine = rules[area] ?? {};
    const named = f.areas[area] ?? [];
    const label = FIT_AREA_LABEL[area];
    for (const n of named) {
      const level = mine[n.name];
      if (level === "prefer") adjust += PREFER_BONUS;
      else if (level === "avoid") {
        adjust -= AVOID_PENALTY;
        reasons.push(`${label}: ${n.name} (Prefer to avoid)`);
      } else if (level === "never") {
        const besideAllowed = n.alongside && named.some((o) => o.name !== n.name && mine[o.name] !== "never");
        if (besideAllowed) {
          adjust -= AVOID_PENALTY;
          reasons.push(`${label}: ${n.name} listed as an option (Never)`);
        } else {
          hidden = true;
          reasons.push(`${label}: ${n.name} (Never)`);
        }
      }
    }
    const musts = Object.keys(mine).filter((k) => mine[k] === "must");
    if (musts.length && named.length && !named.some((n) => musts.includes(n.name))) {
      hidden = true;
      reasons.push(`${label}: not ${musts.join(" or ")} (Must have)`);
    }
    tags.push({ area, items: named.map((n) => ({ name: n.name, tone: mine[n.name] ?? "none" })), listed: named.length > 0, checked });
  }
  return { hidden, reasons, adjust, tags };
}

/** Your saved rules, or the starting ones until you save. Saved rules replace them whole. */
export function fitRulesOf(s: Pick<Settings, "fitRules">): FitRulesT {
  const p = FitRules.safeParse(s.fitRules);
  return p.success && s.fitRules ? p.data : DEFAULT_FIT_RULES;
}

/** What Save accepts: the four levels, and only items in each area's list. Null when anything else. */
export function parseFitRules(input: unknown): FitRulesT | null {
  const p = FitRules.safeParse(input);
  if (!p.success) return null;
  for (const area of FIT_AREAS) for (const item of Object.keys(p.data[area] ?? {})) if (!FIT_CATALOG[area].some((i) => i.name === item)) return null;
  return p.data;
}
