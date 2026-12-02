import { describe, expect, it } from "vitest";
import { jobFit, roleJobs, yearsFit, yearsOf, type RoleJobsInput } from "@/lib/domain/roleJobs";
import type { TargetRole } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";

// "Jobs by role" on Market: how many are open per role, and the closest matches (29 Nov 2026).

const DAY = "2026-11-29";
let n = 0;
const post = (title: string, over: Partial<TechPosting> = {}): TechPosting => ({
  fingerprint: `f${++n}`,
  title,
  company: `Co ${n}`,
  family: "software" as never,
  seniority: "unstated" as never,
  mode: "remote",
  region: "us",
  payMin: null,
  payMax: null,
  skills: [],
  yearsMin: null,
  sources: ["greenhouse"],
  url: `https://example.com/${n}`,
  postedAt: null,
  firstSeen: "2026-11-27",
  lastSeen: DAY,
  ...over,
});
const roles: TargetRole[] = [
  { name: "AI Automation Engineer", titles: ["automation engineer"] },
  { name: "Software Engineer", titles: ["software engineer"] },
];
const base = (postings: TechPosting[], over: Partial<RoleJobsInput> = {}): RoleJobsInput => ({ postings, today: DAY, roles, skills: ["Python", "n8n", "TypeScript"], years: 2, maxYears: 3, ...over });

describe("Jobs by role: the counts", () => {
  it("counts every open job per role, then those at your level, then those you could work", () => {
    const rows = roleJobs(
      base([
        post("Automation Engineer", { mode: "remote" }),
        post("Automation Engineer", { mode: "onsite", region: "utah" }),
        post("Automation Engineer", { mode: "onsite", region: "us" }),
        post("Senior Automation Engineer"),
        post("Software Engineer", { yearsMin: 6 }),
        post("Software Engineer", { lastSeen: "2026-10-01", firstSeen: "2026-09-01" }),
        post("Product Designer"),
      ]),
    );
    expect(rows.map((r) => [r.role, r.all, r.atLevel, r.workable])).toEqual([
      ["AI Automation Engineer", 4, 3, 2],
      ["Software Engineer", 1, 0, 0],
    ]);
  });
});

describe("Jobs by role: the closest matches", () => {
  it("ranks jobs at your level by the skills you have and the years asked", () => {
    const rows = roleJobs(
      base([
        post("Automation Engineer", { company: "Few", skills: ["Python", "Go", "Rust", "Kafka"] }),
        post("Automation Engineer", { company: "Best", skills: ["Python", "n8n"], yearsMin: 2, payMin: 100_000, payMax: 130_000 }),
        post("Automation Engineer", { company: "Long", skills: ["Python", "n8n"], yearsMin: 3 }),
        // More years than your limit: above your level, so never a match.
        post("Automation Engineer", { company: "Too long", skills: ["Python", "n8n"], yearsMin: 5 }),
        post("Senior Automation Engineer", { company: "Senior", skills: ["Python", "n8n"] }),
      ]),
    );
    const m = rows[0]!.matches;
    expect(m.map((x) => x.company)).toEqual(["Best", "Long", "Few"]);
    expect(m[0]).toMatchObject({ fit: 100, have: ["Python", "n8n"], missing: [], yearsMin: 2, where: "remote", pay: "$100k–$130k" });
    expect(m[2]).toMatchObject({ have: ["Python"], missing: ["Go", "Rust", "Kafka"] });
  });

  it("scores experience: meets it, one year short, further, or not stated", () => {
    expect([yearsFit(2, 2), yearsFit(3, 2), yearsFit(5, 2), yearsFit(null, 2), yearsFit(3, null)]).toEqual([1, 0.6, 0, 0.7, 0.5]);
    expect(jobFit(post("X", { skills: [] }), new Set(), 2).fit).toBe(56);
    expect([yearsOf("2"), yearsOf("3+ years"), yearsOf(""), yearsOf(undefined)]).toEqual([2, 3, null, null]);
  });
});
