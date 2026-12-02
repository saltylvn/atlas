// The role fit study: job postings the owner saved, each scored against their work and grouped
// into kinds of role. This file keeps the summary the Career Mentor reads and the Target Roles
// tab shows.
// SAMPLE DATA: the public copy carries made-up groups, postings, scores and gaps, not the
// owner's study. Fit scores are a judgment of requirements met, 0 to 100: a guide, not a measurement.

export interface StudiedPosting {
  title: string;
  company: string;
  /** 0 to 100. */
  fit: number;
  /** Years of experience asked for, or null when the posting states none. */
  years: number | null;
}

export interface RoleGroup {
  rank: 1 | 2 | 3 | 4;
  name: string;
  /** What the job is, in one line. */
  is: string;
  stance: "target" | "stretch" | "fallback";
  /** Titles that fall in this group. */
  titles: string[];
  postings: StudiedPosting[];
  /** Projects to lead with, strongest first. */
  leadWith: string[];
}

export interface FitGap {
  rank: number;
  gap: string;
  /** How many of the first ten postings asked for it. */
  askedIn: number;
  /** The step that closes it. */
  close: string;
}

export const ROLE_FIT = {
  on: "2026-01-15",
  postings: 8,
  notion: "https://example.com/role-fit-study",
  groups: [
    {
      rank: 1,
      name: "Sample role group A",
      is: "A first kind of role, described in one line.",
      stance: "target",
      titles: ["Sample Title A1", "Sample Title A2"],
      postings: [
        { title: "Sample Title A1", company: "Example Co 1", fit: 80, years: 1 },
        { title: "Sample Title A2", company: "Example Co 2", fit: 70, years: 2 },
        { title: "Sample Title A2", company: "Example Co 3", fit: 60, years: null },
      ],
      leadWith: ["Sample project one", "Sample project two"],
    },
    {
      rank: 2,
      name: "Sample role group B",
      is: "A second kind of role, described in one line.",
      stance: "target",
      titles: ["Sample Title B1", "Sample Title B2"],
      postings: [
        { title: "Sample Title B1", company: "Example Co 4", fit: 75, years: 2 },
        { title: "Sample Title B2", company: "Example Co 5", fit: 65, years: 3 },
        { title: "Sample Title B1", company: "Example Co 6", fit: 40, years: 5 },
      ],
      leadWith: ["Sample project two", "Sample project three"],
    },
    {
      rank: 3,
      name: "Sample role group C",
      is: "A third kind of role: a stretch.",
      stance: "stretch",
      titles: ["Sample Title C1"],
      postings: [{ title: "Sample Title C1", company: "Example Co 7", fit: 62, years: 5 }],
      leadWith: ["Sample project one"],
    },
    {
      rank: 4,
      name: "Sample role group D",
      is: "A fourth kind of role: a fallback.",
      stance: "fallback",
      titles: ["Sample Title D1"],
      postings: [{ title: "Sample Title D1", company: "Example Co 8", fit: 30, years: 0 }],
      leadWith: ["Sample project three"],
    },
  ] satisfies RoleGroup[],
  gaps: [
    { rank: 1, gap: "Sample gap one", askedIn: 3, close: "A sample step that would close the first gap." },
    { rank: 2, gap: "Sample gap two", askedIn: 2, close: "A sample step that would close the second gap." },
    { rank: 3, gap: "Sample gap three", askedIn: 1, close: "A sample step that would close the third gap." },
  ] satisfies FitGap[],
  filters: ["Sample filter: skip postings that ask for something you have ruled out."],
} as const;

const best = (g: RoleGroup) => [...g.postings].sort((a, b) => b.fit - a.fit);

/** The top fit among a group's postings, or 0. */
export const topFit = (g: RoleGroup): number => best(g)[0]?.fit ?? 0;

/** The average of a group's three best fits, rounded. */
export function topThreeAverage(g: RoleGroup): number {
  const top = best(g).slice(0, 3);
  return top.length ? Math.round(top.reduce((s, p) => s + p.fit, 0) / top.length) : 0;
}

/** Every studied posting, best fit first. */
export const rankedPostings = (): (StudiedPosting & { group: string })[] =>
  ROLE_FIT.groups.flatMap((g) => g.postings.map((p) => ({ ...p, group: g.name }))).sort((a, b) => b.fit - a.fit);

/**
 * The study as plain text for the Career Mentor, under 1,500 characters. Each number in it can be
 * cited, since insights are checked against the material they were shown.
 */
export function roleFitBrief(): string {
  const groups = ROLE_FIT.groups.map((g) => `${g.rank}. ${g.name} (${g.stance}). Best: ${best(g).slice(0, 2).map((p) => `${p.company} ${p.fit}`).join(", ")}. Lead with ${g.leadWith.join(", ")}.`);
  const gaps = ROLE_FIT.gaps.map((g) => `${g.rank}. ${g.gap}`).join("; ");
  return [`Role fit study of ${ROLE_FIT.on}, from ${ROLE_FIT.postings} saved postings. Fit is 0 to 100.`, "Role groups, in order:", ...groups, `Gaps to close, in order: ${gaps}.`, `Filters: ${ROLE_FIT.filters.join(" ")}`].join("\n");
}
