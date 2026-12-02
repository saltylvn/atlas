import { describe, expect, it } from "vitest";
import { decideRows, DECIDE_MIN_POSTINGS, orderNote, whatChanged, type DecideInput } from "@/lib/domain/marketDecide";
import type { RoleMarket } from "@/lib/domain/market";

// "Decide" on the Market page: which target roles to prioritize, by rules (29 Nov 2026).

const DAY = "2026-11-29";
const m = (role: string, over: Partial<RoleMarket> = {}): RoleMarket => ({ role, postings: 40, thisWeek: 10, lastWeek: 10, trend: "flat", reachable: 0.5, payListed: 8, payMedian: 110_000, topSkills: [], coverage: 0.5, topCompanies: [], ...over });
const app = (targetRole: string, status: string, appliedOn = "2026-11-01") => ({ targetRole, status: status as never, appliedOn });
const base = (over: Partial<DecideInput> = {}): DecideInput => ({
  today: DAY,
  roles: ["AI Automation Engineer", "Software Engineer 1", "AI Solutions Engineer"],
  market: [
    m("AI Automation Engineer", { postings: 12, reachable: 0.5, payMedian: 95_000, coverage: 0.7 }),
    m("Software Engineer 1", { postings: 169, reachable: 0.6, thisWeek: 45, lastWeek: 30, payMedian: 125_000, coverage: 0.6 }),
    m("AI Solutions Engineer", { postings: 4 }),
  ],
  gaps: [{ skill: "n8n", share: 0.34, roles: ["AI Automation Engineer"] }],
  targetSalary: 110_000,
  applications: [app("Software Engineer 1", "replied"), app("Software Engineer 1", "applied"), app("Software Engineer 1", "applied"), app("Software Engineer 1", "interview"), app("AI Automation Engineer", "applied")],
  ...over,
});

describe("Decide: one row per target role", () => {
  it("keeps your order, counts what you could work, and compares pay with your target", () => {
    const rows = decideRows(base());
    expect(rows.map((r) => [r.role, r.rank])).toEqual([["AI Automation Engineer", 1], ["Software Engineer 1", 2], ["AI Solutions Engineer", 3]]);
    expect(rows[1]).toMatchObject({ postings: 169, reachable: 101, change: 0.5, payGap: 15_000, applied: 4, replies: 2, replyRate: 0.5 });
    expect(rows[0]).toMatchObject({ reachable: 6, payGap: -15_000, applied: 1, replyRate: null });
  });

  it("scores a big, well-paid, rising pool above a small one under your target", () => {
    const [auto, swe] = decideRows(base());
    expect(swe!.score).toBeGreaterThan(auto!.score);
    expect(swe!.verdict).toBe("prioritize");
    expect(swe!.reason).toBe("101 of 169 openings are ones you could work; median pay $125k meets your $110k target; you cover 60% of what it asks; new postings up 50% on last week; 2 of your 4 applications got a reply.");
    expect(auto!.reason).toContain("median pay $95k is $15k under your target");
  });

  it("gives no verdict on too few postings, and says how to fix it", () => {
    const thin = decideRows(base())[2]!;
    expect(thin.postings).toBeLessThan(DECIDE_MIN_POSTINGS);
    expect(thin).toMatchObject({ verdict: "thin", reason: "Only 4 postings in 30 days: too few to judge. Check its job titles on Target Roles." });
    expect(decideRows(base({ market: [] })).every((r) => r.verdict === "thin")).toBe(true);
  });

  it("does not state a weekly change from a tiny week, or a reply rate from a few applications", () => {
    const rows = decideRows(base({ market: [m("AI Automation Engineer", { thisWeek: 4, lastWeek: 2 })], applications: [app("AI Automation Engineer", "replied"), app("AI Automation Engineer", "replied", "2026-11-27")] }));
    expect(rows[0]).toMatchObject({ change: null, applied: 1, replyRate: null });
  });
});

describe("Decide: your order against the numbers, and what changed", () => {
  it("says when the best-scoring role is not your first, and stays quiet when it is", () => {
    expect(orderNote(decideRows(base()))).toBe("Software Engineer 1 scores highest (" + decideRows(base())[1]!.score + ") but is 2 on your list; AI Automation Engineer, your first, scores " + decideRows(base())[0]!.score + ". Reorder on Target Roles if the numbers match what you want.");
    expect(orderNote(decideRows(base({ roles: ["Software Engineer 1", "AI Automation Engineer"] })))).toBeNull();
    expect(orderNote(decideRows(base({ market: [] })))).toBeNull();
  });

  it("writes at most five sentences, each from the numbers", () => {
    const lines = whatChanged(base());
    expect(lines).toEqual([
      "Software Engineer 1: 45 new postings this week, up 50% from 30 last week.",
      "Biggest pool you could work: Software Engineer 1, 101 openings in 30 days.",
      "Best pay: Software Engineer 1, median $125k from 8 postings that state it ($15k over your target).",
      "Most asked skill you have not marked as yours: n8n, in 34% of your roles' postings (most in AI Automation Engineer).",
    ]);
    expect(whatChanged(base({ market: [], gaps: [] }))).toEqual([]);
  });
});
