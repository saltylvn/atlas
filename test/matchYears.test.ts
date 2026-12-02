import { describe, expect, it } from "vitest";
import { matchRow } from "@/lib/agents/career";
import type { Candidate } from "@/lib/domain/careerAgent";
import { DEFAULT_FIT_RULES, detect, judge, type FitFacts } from "@/lib/domain/fitRules";
import { rolesFrom } from "@/lib/domain/targetRoles";
import { matchFromPosting, topTen, type TopTenInput } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { JobMatch } from "@/lib/domain/types";

// A posting's years ride on its match (1 Dec 2026): a Good fit is judged for level like every other job.

const today = "2026-11-30";
let n = 0;
const facts = (years?: number | null): FitFacts => ({ ...detect("Software Engineer", "", ""), ...(years === undefined ? {} : { years }) });
const match = (o: Partial<JobMatch> = {}): JobMatch => ({ id: `m${n++}`, key: `key${n}`, title: "Software Engineer", company: "Beta", url: `https://jobs.example/m${n}`, source: "Test", location: "Salt Lake City, UT", role: "Software Engineer", payText: "$100k-$120k", postedAt: "2026-11-29T00:00:00Z", score: 50, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: facts(), createdAt: "2026-11-29T00:00:00Z", ...o });
const input = (o: Partial<TopTenInput> = {}): TopTenInput => ({ kits: [], matches: [], perfect: new Set(), postings: [], roles: rolesFrom(["Software Engineer"]), decided: [], gaps: [], rules: DEFAULT_FIT_RULES, today, maxYears: 3, target: 100_000, stage: "early", ...o });
const cand = (o: Partial<Candidate> = {}) => ({ key: "k", title: "Software Engineer", company: "Acme", url: "https://jobs.example/c", source: "Test", place: { label: "Remote" }, role: { name: "Software Engineer" }, pay: null, postedAt: "2026-11-29T00:00:00Z", score: 60, text: "", ...o }) as unknown as Candidate;
const post = (o: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `p${n++}`, title: "Software Engineer", company: "Gamma", family: "software", seniority: "unstated", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: null, payMax: null, skills: [], sources: ["Test"], url: `https://jobs.example/p${n}`, postedAt: "2026-11-29T00:00:00Z", firstSeen: "2026-11-29", lastSeen: "2026-11-29", fitFacts: detect("Software Engineer", "", ""), ...o }) as TechPosting;

describe("Stored years", () => {
  it("a match row keeps the years its posting asks for", () => {
    expect(matchRow(cand({ text: "You bring 3+ years of experience building APIs." }), today, "morning").fitFacts?.years).toBe(3);
  });
  it("says null when the text was read and states none", () => {
    expect(matchRow(cand({ text: "Build things with a friendly team." }), today, "morning").fitFacts?.years).toBeNull();
  });
  it("leaves years out when there is no text and no years", () => {
    const f = matchRow(cand({ text: "" }), today, "morning").fitFacts;
    expect(f && "years" in f).toBe(false);
  });
  it("uses the feed's years when the text is short", () => {
    expect(matchRow(cand({ text: "", yearsMin: 4 }), today, "morning").fitFacts?.years).toBe(4);
  });
  it("a Market posting's years ride on the match made from it", () => {
    expect(matchFromPosting(post({ yearsMin: 2 }), "Software Engineer", today).fitFacts?.years).toBe(2);
    expect(matchFromPosting(post({ yearsMin: null, skills: ["React"] }), "Software Engineer", today).fitFacts?.years).toBeNull();
    const f = matchFromPosting(post({ yearsMin: null }), "Software Engineer", today).fitFacts;
    expect(!f || !("years" in f)).toBe(true);
  });
});

describe("Top 10, Good-fit path", () => {
  const run = (...ms: JobMatch[]) => topTen(input({ matches: ms })).jobs;

  it("leaves out a Good fit that asks for more years than your limit", () => {
    expect(run(match({ fitFacts: facts(5) }))).toHaveLength(0);
  });
  it("keeps one that asks for 2 and says so", () => {
    const [j] = run(match({ fitFacts: facts(2) }));
    expect(j!.why.join(" ")).toContain("asks for 2 years");
  });
  it("ranks an unknown level 20 under a stated one, and says it", () => {
    const [a, b] = run(match({ fitFacts: facts(2), title: "Software Engineer" }), match({ fitFacts: facts(null), title: "Software Engineer", company: "Delta" }));
    expect(a!.score - b!.score).toBe(20);
    expect(b!.why.join(" ")).toContain("level not stated");
  });
  it("does not call a title that states its level unknown", () => {
    const [j] = run(match({ fitFacts: facts(null), title: "Junior Software Engineer" }));
    expect(j!.why.join(" ")).not.toContain("level not stated");
  });
  it("scores an older row with no years as before", () => {
    const [j] = run(match({ fitFacts: facts() }));
    expect(j!.why.join(" ")).not.toContain("level not stated");
    expect(j!.why.join(" ")).not.toContain("asks for");
  });
});

describe("judge", () => {
  it("ignores years", () => {
    const job = { title: "Software Engineer", company: "Beta", skills: [] };
    expect(judge(facts(5), DEFAULT_FIT_RULES, job)).toEqual(judge(facts(), DEFAULT_FIT_RULES, job));
  });
});
