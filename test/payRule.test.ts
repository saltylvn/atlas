import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { familyOdds } from "@/lib/domain/itPositioning";
import { northStarProgress } from "@/lib/domain/northStarProgress";
import { paysAboveLevel, topReaches } from "@/lib/domain/payRule";
import type { Family, TechPosting } from "@/lib/domain/techMarket";
import { westSnapshot } from "@/lib/domain/west";

// One pay rule (30 Nov 2026): a range reaches your target when its top does; it pays above your
// level when its bottom is 1.5 times the target.

const DAY = "2026-11-25";
const posting = (over: Partial<TechPosting> = {}): TechPosting =>
  ({ fingerprint: "fp1", title: "Software Engineer", company: "Acme", family: "software", seniority: "junior", mode: "remote", region: "us", payMin: null, payMax: null, states: [], skills: [], yearsMin: 1, sources: ["Test"], url: "https://x.example", postedAt: null, firstSeen: DAY, lastSeen: DAY, ...over }) as TechPosting;

describe("topReaches", () => {
  it("is true when the top of the range reaches the target", () => {
    expect(topReaches(105_000, 100_000)).toBe(true);
    expect(topReaches(99_000, 100_000)).toBe(false);
    expect(topReaches(null, 100_000)).toBe(false);
    expect(topReaches(200_000, 0)).toBe(false);
  });
});

describe("paysAboveLevel", () => {
  it("is true when the bottom of the range is 1.5 times the target", () => {
    expect(paysAboveLevel(150_000, 100_000)).toBe(true);
    expect(paysAboveLevel(149_000, 100_000)).toBe(false);
    expect(paysAboveLevel(null, 100_000)).toBe(false);
    expect(paysAboveLevel(500_000, 0)).toBe(false);
  });
});

describe("Every place uses the top of the range", () => {
  it("a West job at $80k to $105k is at a $100k target", () => {
    const s = westSnapshot([posting({ states: ["WA"], payMin: 80_000, payMax: 105_000 })], DAY, { maxYears: 3, target: 100_000, families: new Set<Family>(["software"]) });
    expect(s.jobs[0]!.atTarget).toBe(true);
  });

  it("family odds count a $80k to $105k posting as reaching a $100k target", () => {
    const odds = familyOdds({ postings: [posting({ payMin: 80_000, payMax: 105_000 })], mySkills: [], today: "2026-11-30", maxYears: 2, target: 100_000 });
    expect(odds.find((o) => o.family === "software")!.reach).toBe(1);
  });

  it("readiness counts a $80k to $105k posting toward a $100k goal, and not $80k to $99k", () => {
    const roles = [{ name: "Software Engineer", titles: ["software engineer"] }];
    const run = (payMax: number) => northStarProgress({ postings: [posting({ payMin: 80_000, payMax })], roles, mySkills: [], maxYears: 2, applications: [], goals: [], resumeScores: [], today: "2026-11-26" }).readiness.qualifying;
    expect(run(105_000)).toBe(1);
    expect(run(99_000)).toBe(0);
  });

  it("the domain files use topReaches and the old constant is gone", () => {
    for (const f of ["west.ts", "mentorMarket.ts", "itPositioning.ts", "northStarProgress.ts"]) expect(readFileSync(`lib/domain/${f}`, "utf8")).toContain("topReaches(");
    for (const f of ["west.ts", "mentorMarket.ts", "itPositioning.ts", "careerAgent.ts", "levelPolicy.ts", "searchProfile.ts"]) expect(readFileSync(`lib/domain/${f}`, "utf8")).not.toContain("PAY_ABOVE_LEVEL");
  });
});
