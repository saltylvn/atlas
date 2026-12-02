import { describe, expect, it } from "vitest";
import { COLLECTED_SOURCE, jobHistory, NATIONAL_SOURCE } from "@/lib/domain/jobHistory";
import { countsFromTally, earliestOf, roleTotals } from "@/lib/domain/titleCounts";
import type { TechPosting } from "@/lib/domain/techMarket";

// Two years of job history for tools, and the orange counts on Target Roles (29 Nov 2026).

const DAY = "2026-11-29";
const post = (title: string, firstSeen: string, company = "Acme"): TechPosting =>
  ({ fingerprint: `${title}-${firstSeen}-${company}`, title, company, family: "software", seniority: "unstated", mode: "remote", region: "us", payMin: null, payMax: null, skills: [], sources: ["greenhouse"], url: `https://example.com/${firstSeen}`, postedAt: null, firstSeen, lastSeen: DAY }) as TechPosting;

describe("Job history for a title", () => {
  it("counts the jobs Atlas collected, by month, and keeps the national figures apart and labeled", () => {
    const h = jobHistory({
      title: "Solutions Engineer",
      days: 730,
      today: DAY,
      postings: [post("Solutions Engineer", "2026-11-14", "A"), post("Senior Solutions Engineer", "2026-11-20", "A"), post("Solutions Engineer II", "2026-10-30", "B"), post("Software Engineer", "2026-11-20")],
      benchmarks: [
        { seriesId: "JTS510000000000000JOL", period: "2025-01-01", value: 150, preliminary: false },
        { seriesId: "JTS510000000000000JOL", period: "2026-09-01", value: 120, preliminary: true },
        { seriesId: "OEUN000000000000015121213", period: "2025-01-01", value: 1, preliminary: false },
      ],
    });
    expect(h.collected).toMatchObject({ source: COLLECTED_SOURCE, collectingSince: "2026-10-30", jobs: 3, byMonth: [{ month: "2026-10", jobs: 1 }, { month: "2026-11", jobs: 2 }], topCompanies: [{ company: "A", jobs: 2 }, { company: "B", jobs: 1 }] });
    expect(h.national.source).toBe(NATIONAL_SOURCE);
    expect(h.national.series.find((s) => s.name.includes("Information"))!.points).toEqual([{ month: "2025-01", thousands: 150, preliminary: false }, { month: "2026-09", thousands: 120, preliminary: true }]);
    expect(h.note).toBe(`Atlas began collecting on 2026-10-30: collected counts cover 2026-10-30 to ${DAY}, not the whole window. For earlier months use the national figures, which are broader and not title level.`);
  });
});

describe("Jobs the data pipeline found, for Target Roles", () => {
  const tally = [
    { title: "Solutions Engineer", n: 5, firstSeen: "2026-11-14" },
    { title: "Senior Solutions Architect", n: 2, firstSeen: "2026-11-20" },
    { title: "Software Engineer", n: 40, firstSeen: "2026-11-13" },
  ];
  it("counts every job a title phrase appears in, and each job once under its role", () => {
    expect(countsFromTally(tally, ["solutions engineer", "Solutions Architect", "gtm engineer"])).toEqual({ "solutions engineer": 5, "solutions architect": 2, "gtm engineer": 0 });
    expect(roleTotals(tally, [{ name: "Solutions Engineer", titles: ["solutions engineer", "solutions architect"] }, { name: "Software Engineer", titles: ["software engineer"] }])).toEqual({ "Solutions Engineer": 7, "Software Engineer": 40 });
    expect(earliestOf(tally)).toBe("2026-11-13");
    expect(earliestOf([])).toBeNull();
  });
});
