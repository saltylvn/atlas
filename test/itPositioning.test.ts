import { describe, expect, it } from "vitest";
import { aimLine, certValue, familyOdds, fitRank } from "@/lib/domain/itPositioning";
import type { TechPosting } from "@/lib/domain/techMarket";
import { ADZUNA_IT_QUERIES, ADZUNA_QUERIES, adzunaItQueries, adzunaUrl, adzunaUtahPlan, adzunaUtahQueries, IT_QUERIES_A_DAY, UTAH_QUERIES_A_DAY } from "@/lib/integrations/jobFeeds";

// Where to aim across IT (30 Nov 2026): every family ranked by your odds, and certification value.

const TODAY = "2026-11-30";
let n = 0;
const post = (o: Partial<TechPosting> = {}): TechPosting =>
  ({ fingerprint: `p${n++}`, title: "Engineer", company: `Co${n}`, family: "software", seniority: "junior", mode: "remote", region: "us", payMin: 100_000, payMax: 120_000, skills: ["Python", "SQL"], certs: [], sources: ["Test"], url: "https://x.example", postedAt: null, firstSeen: "2026-11-10", lastSeen: "2026-11-29", yearsMin: 1, ...o }) as TechPosting;
const many = (k: number, o: Partial<TechPosting>) => Array.from({ length: k }, () => post(o));
const base = { mySkills: ["python"], today: TODAY, maxYears: 2, target: 100_000 };

describe("Ranking the IT families by your odds", () => {
  const postings = [
    ...many(12, { family: "devops-cloud", skills: ["AWS", "Python"], payMin: 110_000, payMax: 130_000 }),
    ...many(12, { family: "it-support", skills: ["Windows"], payMin: 50_000, payMax: 60_000, mode: "onsite" }),
    ...many(20, { family: "software", seniority: "senior", yearsMin: 6 }),
    ...many(3, { family: "security", lastSeen: "2026-09-01" }),
  ];
  const odds = familyOdds({ ...base, postings });
  const of = (f: string) => odds.find((o) => o.family === f)!;

  it("counts only postings open to your level, in the last 30 days", () => {
    expect(of("software")).toMatchObject({ all: 20, atLevel: 0 });
    expect(of("security")).toMatchObject({ all: 0, atLevel: 0 });
    expect(of("devops-cloud")).toMatchObject({ atLevel: 12, payMedian: 120_000, reach: 1, remoteShare: 1, thin: false });
  });

  it("puts the family with pay at your target and skills you have first", () => {
    expect(odds[0]!.family).toBe("devops-cloud");
    expect(of("devops-cloud").score).toBeGreaterThan(of("it-support").score);
    expect(of("it-support")).toMatchObject({ reach: 0, coverage: 0 });
    expect(of("devops-cloud").skills.find((s) => s.skill === "Python")!.yours).toBe(true);
    expect(aimLine(odds, 100_000)).toMatch(/^Best odds at your level: DevOps, cloud and infrastructure/);
    expect(aimLine(familyOdds({ ...base, postings: [] }), 100_000)).toMatch(/^Not enough postings/);
  });
});

describe("What certifications are worth", () => {
  it("lists certifications named in 3 or more postings at your level, with their pay", () => {
    const postings = [...many(4, { family: "security", certs: ["Security+"], payMin: 90_000, payMax: 110_000 }), ...many(2, { certs: ["CCNA"] }), ...many(6, {})];
    const v = certValue(postings, TODAY, 2, 100_000);
    expect(v.certs.map((c) => c.cert)).toEqual(["Security+"]);
    expect(v.certs[0]).toMatchObject({ n: 4, payMedian: 100_000, families: ["Security"] });
    expect(v.base).toBe(12);
  });
});

describe("The Scout's wider IT searches", () => {
  it("runs three a day in turn, covering every kind within three days", () => {
    expect(adzunaItQueries(1)).toHaveLength(IT_QUERIES_A_DAY);
    const seen = new Set([1, 2, 3].flatMap(adzunaItQueries));
    expect(seen.size).toBe(ADZUNA_IT_QUERIES.length);
  });
});

describe("Ranks and Utah searches", () => {
  it("words a rank as the owner asked", () => {
    expect([1, 2, 3, 4, 11, 22].map(fitRank)).toEqual(["1st best fit", "2nd best fit", "3rd best fit", "4th best fit", "11th best fit", "22nd best fit"]);
  });

  it("searches Utah four times a day, covering every kind of role within four days", () => {
    expect(adzunaUtahQueries(1)).toHaveLength(UTAH_QUERIES_A_DAY);
    expect(new Set([1, 2, 3, 4].flatMap(adzunaUtahQueries)).size).toBe(ADZUNA_QUERIES.length + ADZUNA_IT_QUERIES.length);
  });

  it("looks within 40 km of Salt Lake City first, then statewide", () => {
    const plan = adzunaUtahPlan(5);
    expect(plan.map((p) => p.where)).toEqual(["Salt Lake City", "Salt Lake City", "Utah", "Utah"]);
    expect(plan.map((p) => p.query)).toEqual(adzunaUtahQueries(5));
    const k = { id: "i", key: "k" };
    expect(adzunaUrl("devops", k, "Salt Lake City", 40)).toContain("&where=Salt%20Lake%20City&distance=40&");
    expect(adzunaUrl("devops", k, "Utah")).not.toContain("distance");
  });
});
