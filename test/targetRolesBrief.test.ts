import { describe, expect, it } from "vitest";
import { mondayOf } from "@/lib/domain/dates";
import { eligible, observe, type MentorInput } from "@/lib/domain/mentor";
import { biggerPool, POOL_MIN, targetRolesBrief, type TargetRolesInput } from "@/lib/domain/targetRolesBrief";

// The Career Mentor reads Target Roles every review, and says when a lower role has a bigger pool (25 Nov 2026).

const DAY = "2026-11-25";
const m = (role: string, postings: number, over = {}) => ({ role, postings, thisWeek: Math.round(postings / 4), lastWeek: 0, payMedian: 120_000, coverage: 0.6, ...over });
const base = (over: Partial<TargetRolesInput> = {}): TargetRolesInput => ({
  today: DAY,
  roles: ["AI Automation Engineer", "Software Engineer 1", "AI Solutions Engineer"],
  profiles: [{ role: "AI Automation Engineer", does: "Builds workflows that connect tools.", closeSkill: "n8n", closeWhy: "Asked in half the postings.", project: "A small n8n flow with tests." }],
  descriptions: [{ role: "Software Engineer 1", description: "Builds and ships product features." }],
  market: [m("AI Automation Engineer", 12), m("Software Engineer 1", 169), m("AI Solutions Engineer", 48)],
  ...over,
});

describe("Target Roles as the Mentor reads it", () => {
  it("lists your roles in your order, with what each is, its openings and the gap to close first", () => {
    const text = targetRolesBrief(base());
    expect(text.split("\n")[0]).toBe("Your top 3 target roles, in your order (set on Target Roles in Atlas):");
    expect(text).toContain("1. AI Automation Engineer. Builds workflows that connect tools. Openings: 12 in 30 days, 3 new this week; you cover 60% of what it asks; median pay $120k. Gap to close first: n8n (Asked in half the postings.). Project worth building: A small n8n flow with tests.");
    expect(text).toContain("2. Software Engineer 1. Builds and ships product features. Openings: 169 in 30 days");
    expect(targetRolesBrief(base({ market: [] }))).toContain("3. AI Solutions Engineer. Openings: not counted yet.");
  });
});

describe("The bigger pool", () => {
  it("says when a role lower on your list has clearly more openings, the biggest gap first", () => {
    const o = biggerPool(base())!;
    expect(o).toMatchObject({ id: "targeting:bigger-pool:Software Engineer 1", area: "targeting", metric: mondayOf(DAY) });
    expect(o.fact).toBe("Software Engineer 1 has 169 openings in the last 30 days, against 12 for AI Automation Engineer, which is 1 on your list to its 2.");
    expect(o.action).toContain("Consider moving Software Engineer 1 up on Target Roles");
  });

  it("stays quiet when your order already follows the openings, or the counts are too small", () => {
    expect(biggerPool(base({ market: [m("AI Automation Engineer", 200), m("Software Engineer 1", 150), m("AI Solutions Engineer", 100)] }))).toBeNull();
    expect(biggerPool(base({ market: [m("AI Automation Engineer", 2), m("Software Engineer 1", POOL_MIN - 1)] }))).toBeNull();
    expect(biggerPool(base({ market: [] }))).toBeNull();
  });

  it("reaches the Mentor's observations, once a week", () => {
    const input: MentorInput = { today: DAY, slot: "morning", roles: base().roles as string[], applications: [], approvals: [], matches: [], market: null, skills: ["Python"], resumes: null, answersWritten: 9, answersTotal: 9, linkedin: "", plan: 0, prior: [], targetRoles: base() };
    const o = observe(input).find((x) => x.id.startsWith("targeting:bigger-pool"));
    expect(o).toBeDefined();
    const said = { id: "i1", forDate: "2026-11-24", slot: "morning" as const, key: o!.id, area: o!.area, title: "t", body: "b", action: "a", evidence: [], metric: o!.metric, writer: "rules" as const, status: "new" as const, createdAt: "2026-11-24T16:00:00Z" };
    expect(eligible({ ...input, prior: [said] }).some((x) => x.id === o!.id)).toBe(false);
  });
});
