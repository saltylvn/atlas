// New job postings per target role this week, this month and in the last 6 months (owner's
// request, 29 Nov 2026), for "Jobs by role" on the Market page, with one plain line on the pace.
//
// A posting counts in a window when the data pipeline first saw it inside it. Postings are kept
// for good (since 29 Nov 2026), so the windows fill in as collection goes on; until then each
// says how far back the data goes.
//
// Pure: title tallies in, counts and a sentence out. No I/O.

import { daysBetween } from "./dates";
import type { TargetRole } from "./targetRoles";
import { roleTotals, type TitleTally } from "./titleCounts";
import type { LocalDate } from "./types";

export const WINDOWS = [
  { id: "week", label: "This week", days: 7 },
  { id: "month", label: "This month", days: 30 },
  { id: "half", label: "Last 6 months", days: 182 },
] as const;

export type WindowId = (typeof WINDOWS)[number]["id"];

export interface RoleWindows {
  role: string;
  week: number;
  month: number;
  half: number;
  /** One sentence on this week's pace against the average week, or null when there is too little to compare. */
  pace: string | null;
}

/** Fewer weeks of data than this and no pace is stated. */
const MIN_WEEKS = 2;
/** A pace within this share of the average is "about the same". */
const STEADY = 0.15;

/** Days of data the pipeline holds up to today: from the day collection began. */
export const daysCollected = (today: LocalDate, since: LocalDate | null): number => (since ? daysBetween(since, today) + 1 : 0);

export function roleWindows(tallies: Readonly<Record<WindowId, readonly TitleTally[]>>, roles: TargetRole[], today: LocalDate, since: LocalDate | null): RoleWindows[] {
  const totals = Object.fromEntries(WINDOWS.map((w) => [w.id, roleTotals(tallies[w.id], roles)])) as Record<WindowId, Record<string, number>>;
  // The average week over the month, counting only the days the pipeline has been collecting.
  const monthDays = Math.min(30, daysCollected(today, since));
  const weeks = monthDays / 7;
  return roles.map((r) => {
    const week = totals.week[r.name] ?? 0;
    const month = totals.month[r.name] ?? 0;
    const half = totals.half[r.name] ?? 0;
    let pace: string | null = null;
    if (weeks >= MIN_WEEKS && month > 0) {
      const avg = month / weeks;
      const change = (week - avg) / avg;
      pace =
        Math.abs(change) < STEADY
          ? `This week's ${week} new postings are about an average week (${Math.round(avg)}).`
          : `This week's ${week} new postings are ${Math.round(Math.abs(change) * 100)}% ${change > 0 ? "above" : "below"} an average week (${Math.round(avg)}).`;
    }
    return { role: r.name, week, month, half, pace };
  });
}
