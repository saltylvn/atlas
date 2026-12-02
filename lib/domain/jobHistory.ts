// Job history for tools (owner's request, 29 Nov 2026): how many jobs a title had, as far as
// two years back, with two kinds of source kept apart and labeled:
//
//   collected  jobs Atlas's data pipeline collected itself from job boards and feeds, title by
//              title. It only goes back to the day collection began.
//   national   older, broader data from a public source: the U.S. Bureau of Labor Statistics
//              JOLTS job openings, monthly, already stored by the Scout. Not title level.
//
// Pure: records in, a labeled summary out. No I/O.

import { addDays } from "./dates";
import type { BenchmarkPoint } from "./benchmarks";
import { phrase } from "./roleDefs";
import type { TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

/** JOLTS series kept for this view: openings in all industries, and in the Information sector (most tech jobs). */
export const JOLTS_SERIES: Readonly<Record<string, string>> = {
  JTS000000000000000JOL: "Job openings, all U.S. industries",
  JTS510000000000000JOL: "Job openings, Information sector",
};

export const COLLECTED_SOURCE = "Collected by Atlas: job boards and feeds the Scout reads, title by title";
export const NATIONAL_SOURCE = "U.S. Bureau of Labor Statistics, JOLTS (monthly, in thousands; all occupations, not title level)";

export interface JobHistory {
  title: string;
  from: LocalDate;
  to: LocalDate;
  collected: {
    source: string;
    /** The first day Atlas has any job for: nothing collected exists before it. */
    collectingSince: LocalDate | null;
    jobs: number;
    byMonth: { month: string; jobs: number }[];
    topCompanies: { company: string; jobs: number }[];
    examples: { title: string; company: string; firstSeen: LocalDate; lastSeen: LocalDate; url: string }[];
  };
  national: { source: string; series: { name: string; points: { month: string; thousands: number; preliminary: boolean }[] }[] };
  note: string;
}

export function jobHistory(input: { title: string; days: number; today: LocalDate; postings: readonly TechPosting[]; benchmarks: readonly BenchmarkPoint[] }): JobHistory {
  const from = addDays(input.today, -input.days);
  const want = ` ${phrase(input.title)} `;
  const collectingSince = input.postings.reduce<string | null>((m, p) => (!m || p.firstSeen < m ? p.firstSeen : m), null);
  const hits = input.postings.filter((p) => p.firstSeen >= from && ` ${phrase(p.title)} `.includes(want)).sort((a, b) => b.firstSeen.localeCompare(a.firstSeen));
  const count = (keys: string[]) => [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())];
  const byMonth = count(hits.map((p) => p.firstSeen.slice(0, 7)))
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, jobs]) => ({ month, jobs }));
  const topCompanies = count(hits.map((p) => p.company))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([company, jobs]) => ({ company, jobs }));
  const series = Object.entries(JOLTS_SERIES).map(([id, name]) => ({
    name,
    points: input.benchmarks
      .filter((b) => b.seriesId === id && b.period >= from)
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((b) => ({ month: b.period.slice(0, 7), thousands: b.value, preliminary: b.preliminary })),
  }));
  const note =
    collectingSince && collectingSince > from
      ? `Atlas began collecting on ${collectingSince}: collected counts cover ${collectingSince} to ${input.today}, not the whole window. For earlier months use the national figures, which are broader and not title level.`
      : `Collected counts cover ${from} to ${input.today}.`;
  return {
    title: input.title,
    from,
    to: input.today,
    collected: { source: COLLECTED_SOURCE, collectingSince, jobs: hits.length, byMonth, topCompanies, examples: hits.slice(0, 15).map((p) => ({ title: p.title, company: p.company, firstSeen: p.firstSeen, lastSeen: p.lastSeen, url: p.url })) },
    national: { source: NATIONAL_SOURCE, series },
    note,
  };
}
