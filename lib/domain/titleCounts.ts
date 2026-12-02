// How many recent postings each job title matches, for the title editor on Target Roles
// (owner's request, 29 Nov 2026): so you can see which titles bring in jobs before you move or
// drop one. A title matches a posting whose title contains it as whole words, the way the
// role matcher reads titles (lib/domain/roleDefs.ts phrase()).
//
// Pure: postings in, counts out. No I/O.

import { roleFor } from "./careerAgent";
import { phrase } from "./roleDefs";
import type { TargetRole } from "./targetRoles";

/** Jobs per exact posting title (the database groups them): `n` jobs carry `title`. */
export interface TitleTally {
  title: string;
  n: number;
  firstSeen: string;
}

/** Jobs whose title contains each phrase, as whole words, from a tally of titles. */
export function countsFromTally(tally: readonly TitleTally[], phrases: readonly string[]): Record<string, number> {
  const padded = tally.map((t) => ({ t: ` ${phrase(t.title)} `, n: t.n }));
  const out: Record<string, number> = {};
  for (const p of new Set(phrases.map(phrase).filter(Boolean))) out[p] = padded.reduce((sum, x) => (x.t.includes(` ${p} `) ? sum + x.n : sum), 0);
  return out;
}

/** Jobs found per role: each job counted once, under the one role the matcher gives its title. */
export function roleTotals(tally: readonly TitleTally[], roles: TargetRole[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(roles.map((r) => [r.name, 0]));
  for (const t of tally) {
    const role = roleFor(t.title, roles);
    if (role) out[role.name] = (out[role.name] ?? 0) + t.n;
  }
  return out;
}

/** The first day in a tally, or null when it is empty. */
export const earliestOf = (tally: readonly TitleTally[]): string | null => tally.reduce<string | null>((m, t) => (!m || t.firstSeen < m ? t.firstSeen : m), null);

/** Postings whose title contains each phrase, as whole words. Phrases not given are not counted. */
export function titleCounts(postingTitles: readonly string[], phrases: readonly string[]): Record<string, number> {
  const padded = postingTitles.map((t) => ` ${phrase(t)} `);
  const out: Record<string, number> = {};
  for (const p of new Set(phrases.map(phrase).filter(Boolean))) out[p] = padded.filter((t) => t.includes(` ${p} `)).length;
  return out;
}

/** A role's titles, busiest first, cut to `max`: what "Keep the busiest" leaves. Ties keep their order. */
export function busiest(titles: readonly string[], counts: Readonly<Record<string, number>>, max: number): string[] {
  return titles
    .map((t, i) => ({ t, i, n: counts[phrase(t)] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, max)
    .map((x) => x.t);
}
