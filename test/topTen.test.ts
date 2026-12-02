import { describe, expect, it } from "vitest";
import { DEFAULT_FIT_RULES, detect } from "@/lib/domain/fitRules";
import { rolesFrom } from "@/lib/domain/targetRoles";
import { shownWhy, topTen, type TopTenInput } from "@/lib/domain/topTen";
import type { DecideRow } from "@/lib/domain/marketDecide";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { Approval, JobMatch } from "@/lib/domain/types";

// The Top 10 to apply to (30 Nov 2026): one ranking from your queue, Good fits and Market.

const today = "2026-11-30";
let n = 0;
const kit = (o: Partial<Approval> = {}): Approval => ({ id: `k${n++}`, kind: "application", title: "Software Engineer at Acme", detail: "", url: `https://jobs.example/${n}`, matchId: null, status: "pending", decidedAt: null, createdAt: "2026-11-29T00:00:00Z", ...o });
const match = (o: Partial<JobMatch> = {}): JobMatch => ({ id: `m${n++}`, key: `key${n}`, title: "Software Engineer", company: "Beta", url: `https://jobs.example/m${n}`, source: "Test", location: "Salt Lake City, UT", role: "Software Engineer", payText: "$100k-$120k", postedAt: "2026-11-29T00:00:00Z", score: 50, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: detect("Software Engineer", "", ""), createdAt: "2026-11-29T00:00:00Z", ...o });
const post = (o: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `p${n++}`, title: "Software Engineer", company: "Gamma", family: "software", seniority: "unstated", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: null, payMax: null, skills: [], sources: ["Test"], url: `https://jobs.example/p${n}`, postedAt: "2026-11-29T00:00:00Z", firstSeen: "2026-11-29", lastSeen: "2026-11-29", fitFacts: detect("Software Engineer", "", ""), ...o }) as TechPosting;
const decided: DecideRow[] = [{ role: "Software Engineer", rank: 1, postings: 40, reachable: 12, thisWeek: 6, lastWeek: 5, change: 0.2, payMedian: 105_000, payListed: 10, payGap: 5_000, coverage: 0.6, applied: 0, replies: 0, replyRate: null, score: 70, verdict: "go", reason: "" } as unknown as DecideRow];

const input = (o: Partial<TopTenInput> = {}): TopTenInput => ({ kits: [], matches: [], perfect: new Set(), postings: [], roles: rolesFrom(["Software Engineer"]), decided, gaps: [], rules: DEFAULT_FIT_RULES, today, maxYears: 2, target: 100_000, stage: "early", ...o });

describe("The Top 10", () => {
  it("returns at most ten, best first", () => {
    const matches = Array.from({ length: 14 }, (_, i) => match({ score: 10 + i, title: `Software Engineer ${i}` }));
    const t = topTen(input({ matches }));
    expect(t.jobs).toHaveLength(10);
    expect(t.jobs.map((j) => j.score)).toEqual([...t.jobs.map((j) => j.score)].sort((a, b) => b - a));
  });

  it("shows a job from Market and your queue once, as the queued one", () => {
    const url = "https://jobs.example/same";
    const t = topTen(input({ kits: [kit({ url })], postings: [post({ url })] }));
    expect(t.jobs.filter((j) => j.url === url).map((j) => j.source)).toEqual(["queue"]);
  });

  it("also treats the same company and title as one job", () => {
    const t = topTen(input({ matches: [match({ company: "Gamma", title: "Software Engineer" })], postings: [post({ company: "gamma", title: "software engineer" })] }));
    expect(t.jobs.map((j) => j.source)).toEqual(["fit"]);
  });

  it("leaves out what your rules hide, and counts it", () => {
    const t = topTen(input({ matches: [match({ fitFacts: detect("Software Engineer", "Salesforce Apex", "") }), match({ company: "Delta" })] }));
    expect(t.jobs).toHaveLength(1);
    expect(t.hidden).toBe(1);
  });

  it("takes Market jobs only in your roles, at your level, seen this week", () => {
    const t = topTen(input({ postings: [post({ title: "Registered Nurse" }), post({ seniority: "senior" }), post({ lastSeen: "2026-11-20" }), post()] }));
    expect(t.jobs).toHaveLength(1);
  });

  it("ranks a staffing agency's Market job 10 below a direct employer's", () => {
    const t = topTen(input({ postings: [post({ company: "Robert Half", title: "Software Engineer A" }), post({ company: "Gamma", title: "Software Engineer A" })] }));
    const [direct, agency] = t.jobs;
    expect(direct!.score - agency!.score).toBe(10);
  });

  it("scores a Market job and a Good fit with the same signals within 15 points", () => {
    const t = topTen(input({ matches: [match({ title: "Software Engineer M" })], postings: [post({ title: "Software Engineer P" })] }));
    const [a, b] = t.jobs;
    expect(Math.abs(a!.score - b!.score)).toBeLessThanOrEqual(15);
  });

  it("gives market reasons only from the market facts", () => {
    const j = topTen(input({ matches: [match()] })).jobs[0]!;
    expect(j.market[0]).toBe("Software Engineer: 12 openings you could work in 30 days, median pay $105k (your target $100k).");
  });
});

describe("Top 10 card reasons", () => {
  it("leaves out the 'you know' reason the card already shows as a link, and keeps the rest", () => {
    expect(shownWhy({ why: ["fresh this week", "you know Sam there"], referral: { id: "c1", name: "Sam" } })).toEqual(["fresh this week"]);
    expect(shownWhy({ why: ["fresh this week", "you know Sam there"] })).toEqual(["fresh this week", "you know Sam there"]);
  });
});
