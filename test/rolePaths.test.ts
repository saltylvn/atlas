import { describe, expect, it } from "vitest";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { TargetRole } from "@/lib/domain/targetRoles";
import { buildRolePaths, checkStory, coverageNow, ladderRole, parseRolePaths, roleFacts, roleSummary, similarity, topTitles } from "@/lib/domain/rolePaths";

// The Career Map by target role (29 Nov 2026): one path per role, from postings at every level.

let n = 0;
const post = (title: string, o: Partial<TechPosting> = {}): TechPosting => ({
  fingerprint: `f${n++}`,
  title,
  company: `Co ${n % 7}`,
  family: "solutions",
  seniority: "unstated",
  mode: "remote",
  region: "us",
  payMin: null,
  payMax: null,
  skills: [],
  sources: ["Test"],
  url: "https://example.com/j",
  postedAt: null,
  firstSeen: "2026-11-20",
  lastSeen: "2026-11-28",
  ...o,
}) as TechPosting;

const ROLES: TargetRole[] = [
  { name: "Solutions Engineer", titles: ["solutions engineer", "sales engineer"] },
  { name: "Forward Deployed Engineer", titles: ["forward deployed engineer"] },
  { name: "Software Engineer", titles: ["software engineer", "backend engineer"] },
];

describe("Which role a title climbs", () => {
  it("matches every level, managers included, specific roles before Software Engineer", () => {
    expect(ladderRole("Senior Manager, Solutions Engineering", ROLES)?.name).toBe("Solutions Engineer");
    expect(ladderRole("Staff Forward Deployed Engineer", ROLES)?.name).toBe("Forward Deployed Engineer");
    expect(ladderRole("Forward Deployed Software Engineer", ROLES)?.name).toBe("Forward Deployed Engineer");
    expect(ladderRole("Senior Software Engineer", ROLES)?.name).toBe("Software Engineer");
    expect(ladderRole("Software Engineer Intern", ROLES)).toBeNull();
    expect(ladderRole("Data Analyst", ROLES)).toBeNull();
  });

  it("lists the titles employers use, most common first, without board noise", () => {
    expect(topTitles([post("Senior Solutions Engineer"), post("Senior Solutions Engineer | Remote"), post("Senior Sales Engineer (US)")])).toEqual([
      { name: "Senior Solutions Engineer", n: 2 },
      { name: "Senior Sales Engineer", n: 1 },
    ]);
    expect(similarity(new Map([["SQL", 1]]), new Map([["SQL", 0.5]]))).toBeCloseTo(1);
    expect(similarity(new Map([["SQL", 1]]), new Map([["Go", 1]]))).toBe(0);
  });
});

describe("A role's path", () => {
  const se = ["APIs", "SQL", "Salesforce", "Python"];
  const postings: TechPosting[] = [
    ...Array.from({ length: 6 }, () => post("Associate Solutions Engineer", { seniority: "junior", payMin: 90_000, payMax: 110_000, skills: ["APIs", "SQL"], yearsMin: 1 })),
    ...Array.from({ length: 6 }, () => post("Solutions Engineer II", { seniority: "mid", payMin: 120_000, payMax: 140_000, skills: ["APIs", "SQL", "Salesforce"], yearsMin: 3 })),
    ...Array.from({ length: 8 }, () => post("Senior Solutions Engineer", { seniority: "senior", payMin: 150_000, payMax: 170_000, skills: se, yearsMin: 5 })),
    ...Array.from({ length: 3 }, () => post("Director, Solutions Engineering", { seniority: "manager", payMin: 200_000, payMax: 240_000, skills: se, yearsMin: 8 })),
    // A neighbor: support engineers ask for much the same entry skills.
    ...Array.from({ length: 6 }, () => post("Technical Support Engineer", { seniority: "junior", payMin: 70_000, payMax: 80_000, skills: ["APIs", "SQL"] })),
    // A next step: senior architects build on the senior skills and pay more.
    ...Array.from({ length: 6 }, () => post("Senior Solutions Architect", { seniority: "senior", payMin: 180_000, payMax: 200_000, skills: se })),
    // Too old for the window.
    post("Solutions Engineer", { lastSeen: "2026-01-01" }),
  ];
  const [sePath] = buildRolePaths({ postings, roles: ROLES, day: "2026-11-29", mySkills: ["sql", "APIs"] });

  it("lays out the ladder with real titles, pay and years, and a manager branch", () => {
    // Senior Solutions Architect matches "solutions engineer"? No: it is a neighbor, not the role.
    expect(sePath!.jobs).toBe(23);
    const rung = (l: string) => sePath!.rungs.find((r) => r.level === l)!;
    expect(rung("junior")).toMatchObject({ jobs: 6, payMedian: 100_000, yearsMedian: 1, titles: [{ name: "Associate Solutions Engineer", n: 6 }] });
    expect(rung("senior")).toMatchObject({ jobs: 8, payMedian: 160_000 });
    expect(sePath!.manager).toMatchObject({ jobs: 3, payMedian: 220_000, titles: [{ name: "Director, Solutions Engineering", n: 3 }] });
    expect(sePath!.thin).toBe(true);
  });

  it("finds ways in and next steps by shared skills, and next steps never pay less", () => {
    expect(sePath!.waysIn.map((w) => w.name)).toContain("Technical Support Engineer");
    expect(sePath!.leadsTo.map((w) => w.name)).toContain("Solutions Architect");
    expect(sePath!.leadsTo.every((w) => w.payMedian === null || w.payMedian >= 160_000 * 0.95)).toBe(true);
  });

  it("shows which of each level's top skills you have, against your skills now", () => {
    expect(sePath!.rungs.find((r) => r.level === "senior")!.you.have.sort()).toEqual(["APIs", "SQL"]);
    expect(coverageNow([{ name: "Python" }, { name: "SQL" }], ["python"])).toEqual({ have: ["Python"], missing: ["SQL"] });
  });

  it("compares roles on what matters first, and survives a snapshot round trip", () => {
    expect(roleSummary(sePath!)).toMatchObject({ role: "Solutions Engineer", entryJobs: 6, entryPay: 100_000, seniorPay: 160_000, yearsToSenior: 5 });
    expect(parseRolePaths(JSON.parse(JSON.stringify([sePath, { role: 1 }])))).toHaveLength(1);
    expect(sePath!.story.writer).toBe("rules");
    expect(sePath!.story.text).toMatch(/Technical Support Engineer/);
  });

  it("keeps a model's story only when every number is in the facts and it is plain text", () => {
    const facts = roleFacts(sePath!);
    expect(checkStory("Most people enter as Associate Solutions Engineers, and senior roles pay a median $160k after about 5 years.", facts)).toBeTruthy();
    expect(checkStory("Senior roles pay $300k on average, so the path is lucrative for anyone who sticks with it.", facts)).toBeNull();
    expect(checkStory("See **this** guide at https://example.com for the whole path and more.", facts)).toBeNull();
  });
});
