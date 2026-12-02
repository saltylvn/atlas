import { describe, expect, it } from "vitest";
import { northStarProgress } from "@/lib/domain/northStarProgress";
import type { TargetRole } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { Application, Goal } from "@/lib/domain/types";

// Overall growth on the Growth tab (29 Nov 2026): progress toward a strong early-career offer.

const TODAY = "2026-11-29";
let n = 0;
const post = (o: Partial<TechPosting> = {}): TechPosting =>
  ({ fingerprint: `p${n++}`, title: "Solutions Engineer", company: "Acme", family: "solutions", seniority: "unstated", mode: "remote", region: "us", payMin: 110_000, payMax: 130_000, skills: ["APIs", "SQL"], sources: ["Test"], url: "https://example.com", postedAt: null, firstSeen: "2026-11-20", lastSeen: "2026-11-28", ...o }) as TechPosting;
const ROLES: TargetRole[] = [{ name: "Solutions Engineer", titles: ["solutions engineer"] }];
const app = (o: Partial<Application>): Application => ({ id: `a${n++}`, company: "Acme", role: "Solutions Engineer", payText: "$120,000 - $140,000", status: "applied", appliedOn: "2026-11-10", ...o }) as Application;
const goal = (weekOf: string, done: boolean): Goal => ({ id: `g${n++}`, weekOf, title: "Ship it", area: "career", done, createdAt: "" });

describe("Progress toward the north star", () => {
  const base = { roles: ROLES, mySkills: ["sql"], maxYears: 2, resumeScores: [60, 80], today: TODAY };

  it("counts only postings at the pay target in your roles at your level, and the skills they ask", () => {
    const postings = [
      post({ skills: ["APIs", "SQL", "Python"] }),
      post({ skills: ["APIs"] }),
      post({ payMin: 70_000, payMax: 80_000 }),
      post({ title: "Senior Solutions Engineer" }),
      post({ title: "Data Analyst" }),
      post({ payMin: null, payMax: null }),
      post({ lastSeen: "2026-09-01" }),
    ];
    const p = northStarProgress({ ...base, postings, applications: [], goals: [] });
    expect(p.readiness).toMatchObject({ qualifying: 2, withPay: 3 });
    expect(p.readiness.skills.find((s) => s.skill === "SQL")).toMatchObject({ yours: true, share: 0.5 });
    expect(p.gaps.map((g) => g.skill)).toEqual(["APIs", "Python"]);
    expect(p.next).toMatch(/^Build proof of APIs: 100% of the \$100k\+ postings/);
    expect(p.habits.resumeScore).toBe(70);
  });

  it("tracks this month's applications at the pay target and how far they got", () => {
    const applications = [app({}), app({ status: "interview" }), app({ status: "offer" }), app({ payText: "$80,000" }), app({ payText: "" }), app({ appliedOn: "2026-10-01" })];
    const p = northStarProgress({ ...base, postings: [], applications, goals: [] });
    expect(p.pipeline).toEqual({ applied: 3, replied: 2, interviews: 2, offers: 1, unknownPay: 1 });
  });

  it("shows four weeks of goals, oldest first, and asks for goals when this week has none", () => {
    const goals = [goal("2026-11-23", true), goal("2026-11-23", false), goal("2026-11-02", true)];
    const p = northStarProgress({ ...base, postings: [], applications: [], goals });
    expect(p.habits.weeks.map((w) => [w.week, w.set, w.done])).toEqual([
      ["2026-11-02", 1, 1],
      ["2026-11-09", 0, 0],
      ["2026-11-16", 0, 0],
      ["2026-11-23", 2, 1],
    ]);
    // This week (from Monday 23 Nov) has goals, so the next step is not about setting them.
    expect(p.next).not.toMatch(/Set this week/);
    const none = northStarProgress({ ...base, postings: [], applications: [], goals: goals.filter((g) => g.weekOf !== "2026-11-23") });
    expect(none.next).toMatch(/^Set this week's three goals/);
  });
});
