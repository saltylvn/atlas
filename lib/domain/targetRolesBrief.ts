// What the Career Mentor reads from Target Roles, every review (owner's request, 25 Nov 2026):
// your top roles in your order, what each one is and asks for, the gap to close first, and how
// many openings each has. Mentorship and growth advice are then about these roles, in this order.
//
// And one observation: when a role lower on your list has clearly more openings than the one
// above it, the Mentor says so and suggests the bigger pool. It suggests; you decide on Target Roles.
//
// Pure: records in, text and an observation out. No I/O.

import { mondayOf } from "./dates";
import type { RoleMarket } from "./market";
import type { Observation } from "./mentor";
import type { RoleDescription } from "./roleDescription";
import type { RoleProfile } from "./roleProfile";
import type { LocalDate } from "./types";

export interface TargetRolesInput {
  today: LocalDate;
  /** Your roles, first is the one you want most. */
  roles: readonly string[];
  /** Newest first; the newest per role is used. */
  profiles: readonly Pick<RoleProfile, "role" | "does" | "closeSkill" | "closeWhy" | "project">[];
  descriptions: readonly Pick<RoleDescription, "role" | "description">[];
  /** The Analyst's latest numbers per role, or none. */
  market: readonly Pick<RoleMarket, "role" | "postings" | "thisWeek" | "lastWeek" | "payMedian" | "coverage">[];
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The Target Roles page as plain lines, for the Mentor's model: numbers here may be quoted. */
export function targetRolesBrief(input: TargetRolesInput): string {
  const lines = [`Your top ${input.roles.length} target roles, in your order (set on Target Roles in Atlas):`];
  input.roles.forEach((role, i) => {
    const profile = input.profiles.find((p) => p.role === role);
    const about = input.descriptions.find((d) => d.role === role)?.description ?? profile?.does ?? "";
    const m = input.market.find((r) => r.role === role);
    const parts = [
      `${i + 1}. ${role}.`,
      about ? clip(about, 220) : "",
      m ? `Openings: ${m.postings} in 30 days, ${m.thisWeek} new this week; you cover ${pct(m.coverage)} of what it asks${m.payMedian ? `; median pay $${Math.round(m.payMedian / 1000)}k` : ""}.` : "Openings: not counted yet.",
      profile?.closeSkill ? `Gap to close first: ${profile.closeSkill}${profile.closeWhy ? ` (${clip(profile.closeWhy, 120)})` : ""}.` : "",
      profile?.project ? `Project worth building: ${clip(profile.project, 140)}` : "",
    ];
    lines.push(parts.filter(Boolean).join(" "));
  });
  return lines.join("\n");
}

/** A lower role needs this many times the openings of the role above it, and this many in all, to be worth raising. */
export const POOL_RATIO = 1.5;
export const POOL_MIN = 10;

/**
 * When a role lower on your list has clearly more openings than one above it: the biggest such
 * gap, said once a week. Openings are the Analyst's 30-day count for each of your roles.
 */
export function biggerPool(input: TargetRolesInput): Observation | null {
  const counted = input.roles.map((role, rank) => ({ role, rank, m: input.market.find((r) => r.role === role) })).filter((x) => x.m);
  let best: { low: (typeof counted)[number]; high: (typeof counted)[number]; ratio: number } | null = null;
  for (const low of counted) {
    for (const high of counted) {
      if (high.rank >= low.rank) continue;
      if (low.m!.postings < POOL_MIN) continue;
      const ratio = low.m!.postings / Math.max(1, high.m!.postings);
      if (ratio >= POOL_RATIO && (!best || ratio > best.ratio)) best = { low, high, ratio };
    }
  }
  if (!best) return null;
  const { low, high } = best;
  return {
    id: `targeting:bigger-pool:${low.role}`,
    area: "targeting",
    severity: 58,
    metric: mondayOf(input.today),
    fact: `${low.role} has ${low.m!.postings} openings in the last 30 days, against ${high.m!.postings} for ${high.role}, which is ${high.rank + 1} on your list to its ${low.rank + 1}.`,
    action: `Consider moving ${low.role} up on Target Roles: a bigger pool means more applications that can land. Keep ${high.role} if it is the work you want most.`,
  };
}
