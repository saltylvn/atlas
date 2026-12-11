// One stored posting table (audit of 25 Nov 2026, PR 6).
//
// The Scout writes the same jobs to two tables: market_postings (your roles only, with the
// role's name stored on each row) and tech_postings (every tech job, cleaned and merged across
// boards). Two problems came from the first one:
//   - a stored role name goes stale. On 25 Nov, 149 of its 480 rows carried a name no longer on
//     the list ("Software Engineer", "Solutions Engineer"), and the Analyst's report, which
//     matches names exactly, left them out;
//   - a change to the titles a role stands for reaches only jobs recorded afterwards.
//
// The fix is one source of truth: keep tech_postings, and work out which role a job is from
// its title each time it is read. This file is that reading, in the shape the Analyst already
// uses, so the report's own arithmetic does not change.
//
// The switch is made in two steps. Step 1 (this PR): the Analyst computes its report both
// ways, keeps using the stored rows, and records the differences on its run. Step 2: the
// readers move to this file and the Scout stops writing market_postings.
//
// Pure: rows in, rows out. No I/O.

import { roleFor } from "./careerAgent";
import type { MarketPosting, MarketReport } from "./market";
import { SEARCH_DEFAULTS } from "./searchDefaults";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { LocalDate } from "./types";
import { COMMUTE_FROM_HOME } from "./workplace";

const DRIVE = new Map(COMMUTE_FROM_HOME.map((c) => [c.name, c.min]));

/**
 * Where a cleaned posting sits against your search, as the Scout's coarser reading has it:
 * "remote" (from anywhere in the U.S.), "salt-lake" (a Utah company you could work for: remote,
 * or inside the commute), or "other".
 */
export function placeOf(p: Pick<TechPosting, "region" | "mode" | "city">): MarketPosting["place"] {
  if (p.region === "utah") {
    if (p.mode === "remote") return "salt-lake";
    const min = p.city ? DRIVE.get(p.city) : undefined;
    // A Utah city with no drive time on record is kept, as the Scout keeps it.
    return min !== undefined && min > SEARCH_DEFAULTS.maxCommuteMin ? "other" : "salt-lake";
  }
  return p.mode === "remote" && (p.region === "us" || p.region === "global") ? "remote" : "other";
}

const whereText = (p: Pick<TechPosting, "mode" | "city" | "states">): string => {
  const place = p.city ? `${p.city}, UT` : (p.states ?? []).join(", ");
  const mode = p.mode === "remote" ? "Remote" : p.mode === "hybrid" ? "Hybrid" : p.mode === "onsite" ? "On-site" : "";
  return [mode, place].filter(Boolean).join(" · ");
};

/**
 * The cleaned postings that are one of the roles you watch (your targets and the candidate
 * roles next to them), as your-roles rows. The role is read from the title now, with today's
 * role list, so a renamed role or a new title applies to every stored job at once.
 */
export function rolePostings(tech: readonly TechPosting[], watched: readonly TargetRole[]): MarketPosting[] {
  const roles = [...watched];
  const out: MarketPosting[] = [];
  for (const p of tech) {
    const role = roleFor(p.title, roles);
    if (!role) continue;
    out.push({
      id: p.fingerprint,
      key: p.fingerprint,
      title: p.title,
      company: p.company,
      source: p.sources[0] ?? "",
      url: p.url,
      location: whereText(p),
      role: role.name,
      place: placeOf(p),
      payMin: p.payMin,
      payMax: p.payMax,
      // The cleaned layer keeps yearly U.S. dollars only.
      payUnit: p.payMin !== null && p.payMax !== null ? "year" : "",
      skills: p.skills,
      postedAt: p.postedAt,
      firstSeen: p.firstSeen,
      lastSeen: p.lastSeen,
      createdAt: `${p.firstSeen}T00:00:00.000Z`,
    });
  }
  return out;
}

/** Stored your-roles rows in the window whose role name is not one you watch any more. */
export function staleLabels(stored: readonly Pick<MarketPosting, "role" | "lastSeen">[], watched: readonly TargetRole[], since: LocalDate): number {
  const names = new Set(watched.map((r) => r.name));
  return stored.filter((p) => p.lastSeen >= since && !names.has(p.role)).length;
}

export interface PostingComparison {
  /** Postings behind the report, from the stored your-roles rows and from the cleaned layer. */
  stored: number;
  derived: number;
  /** Each of your roles, the largest difference first. */
  roles: { role: string; stored: number; derived: number }[];
  bestFit: { stored: string | null; derived: string | null };
  staleLabels: number;
}

/** The same report computed both ways, side by side. */
export function compareReports(stored: MarketReport, derived: MarketReport, stale: number): PostingComparison {
  const count = new Map(derived.roles.map((r) => [r.role, r.postings]));
  return {
    stored: stored.total,
    derived: derived.total,
    roles: stored.roles
      .map((r) => ({ role: r.role, stored: r.postings, derived: count.get(r.role) ?? 0 }))
      .sort((a, b) => Math.abs(b.derived - b.stored) - Math.abs(a.derived - a.stored) || a.role.localeCompare(b.role)),
    bestFit: { stored: stored.bestFit?.role ?? null, derived: derived.bestFit?.role ?? null },
    staleLabels: stale,
  };
}

/** The comparison as one short line for the run's trace: counts only. */
export function comparisonNote(c: PostingComparison): string {
  const moved = c.roles.filter((r) => r.stored !== r.derived).slice(0, 2);
  return [
    `Stored rows ${c.stored}, cleaned postings ${c.derived}`,
    moved.length ? `largest differences: ${moved.map((r) => `${r.role} ${r.stored} to ${r.derived}`).join("; ")}` : "every role's count is the same",
    c.bestFit.stored === c.bestFit.derived ? "best fit the same" : `best fit ${c.bestFit.stored ?? "none"} against ${c.bestFit.derived ?? "none"}`,
    c.staleLabels ? `${c.staleLabels} stored rows carry a retired role name` : "",
  ]
    .filter(Boolean)
    .join("; ")
    .concat(".");
}
