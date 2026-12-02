import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ordinal } from "@/lib/domain/itPositioning";
import { decideRows, rankDecide, roleStrengthLine, strengthPositions, type DecideInput, type DecideRow } from "@/lib/domain/marketDecide";
import type { RoleMarket } from "@/lib/domain/market";

// One role-strength number across tabs: Target Roles shows the score Market's Decide table and the Top 10 use.

const row = (over: Partial<DecideRow> = {}): DecideRow => ({
  role: "Software Engineer 1", rank: 1, postings: 40, reachable: 20, thisWeek: 10, lastWeek: 10, change: 0, payMedian: 110_000, payListed: 8, payGap: 0,
  coverage: 0.5, applied: 0, replies: 0, replyRate: null, score: 50, verdict: "keep", reason: "", ...over,
});
const m = (role: string, over: Partial<RoleMarket> = {}): RoleMarket => ({ role, postings: 40, thisWeek: 10, lastWeek: 10, trend: "flat", reachable: 0.5, payListed: 8, payMedian: 110_000, topSkills: [], coverage: 0.5, topCompanies: [], ...over });

describe("roleStrengthLine", () => {
  it("shows score, verdict and place", () => {
    expect(roleStrengthLine(row({ score: 78, verdict: "prioritize" }), 1)).toBe("Market strength 78 of 100 · Prioritize · 1st best fit");
    expect(roleStrengthLine(row({ score: 70, verdict: "prioritize" }), 2)).toBe("Market strength 70 of 100 · Prioritize · 2nd best fit");
    expect(roleStrengthLine(row({ score: 70, verdict: "prioritize" }), 11)).toBe("Market strength 70 of 100 · Prioritize · 11th best fit");
  });
  it("leaves the place out when there is none", () => {
    expect(roleStrengthLine(row({ score: 78, verdict: "prioritize" }), null)).toBe("Market strength 78 of 100 · Prioritize");
  });
  it("says too little data for a thin row", () => {
    expect(roleStrengthLine(row({ score: 12, verdict: "thin" }), 1)).toBe("Market strength: too little data");
  });
  it("is null without a row", () => {
    expect(roleStrengthLine(undefined, null)).toBeNull();
  });
});

describe("strengthPositions", () => {
  it("ranks judged roles by score, best first, and gives thin roles none", () => {
    const pos = strengthPositions([row({ role: "A", rank: 1, score: 40 }), row({ role: "B", rank: 2, score: 80 }), row({ role: "C", rank: 3, score: 5, verdict: "thin" }), row({ role: "D", rank: 4, score: 40 })]);
    expect([pos.get("B"), pos.get("A"), pos.get("D"), pos.get("C")]).toEqual([1, 2, 3, undefined]);
  });
});

describe("one ranking rule", () => {
  it("positions are the non-thin prefix of rankDecide, ties by list rank", () => {
    const rows = [row({ role: "A", rank: 1, score: 40 }), row({ role: "T", rank: 2, score: 90, verdict: "thin" }), row({ role: "B", rank: 3, score: 40 }), row({ role: "C", rank: 4, score: 70 })];
    const ranked = rankDecide(rows);
    expect(ranked.map((r) => r.role)).toEqual(["C", "A", "B", "T"]);
    const judged = ranked.filter((r) => r.verdict !== "thin");
    expect(judged.map((r) => strengthPositions(rows).get(r.role))).toEqual([1, 2, 3]);
    expect(strengthPositions(rows).has("T")).toBe(false);
  });
  it("ordinal suffixes", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"]);
  });
});

describe("one score across tabs", () => {
  const input: DecideInput = {
    today: "2026-11-29",
    roles: ["AI Automation Engineer", "Software Engineer 1"],
    market: [m("AI Automation Engineer", { postings: 12, payMedian: 95_000, coverage: 0.7 }), m("Software Engineer 1", { postings: 169, reachable: 0.6, thisWeek: 45, lastWeek: 30, payMedian: 125_000 })],
    gaps: [],
    targetSalary: 110_000,
    applications: [],
  };
  it("shows on Target Roles the score Decide ranks by", () => {
    const rows = decideRows(input);
    const pos = strengthPositions(rows);
    for (const r of rows) expect(roleStrengthLine(r, pos.get(r.role) ?? null)).toContain(`Market strength ${r.score} of 100`);
  });
  it("the page reads the same loader", () => {
    const src = readFileSync("app/(app)/(career)/career/roles/page.tsx", "utf8");
    expect(src).toContain("roleStrengthLine(");
    expect(src).toContain("loadCareerContext(");
  });
});
