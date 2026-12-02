import { describe, expect, it } from "vitest";
import { candidates, scoreCandidate, tasteFrom, type RawJob } from "@/lib/domain/careerAgent";
import { DEFAULT_FIT_RULES, detect } from "@/lib/domain/fitRules";
import { broadMarket } from "@/lib/domain/mentorMarket";
import { roleJobs } from "@/lib/domain/roleJobs";
import { rolesFrom, ROLE_OPTIONS } from "@/lib/domain/targetRoles";
import { topTen, type TopTenInput } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { Approval, JobMatch } from "@/lib/domain/types";
import { REMOTE_BOARDS } from "@/lib/integrations/jobFeeds";

// Task 4 of the Unison plan: the fit rules and the staffing-agency flag reach every job list, so
// no list recommends a job another one hides.

const today = "2026-11-30";
let n = 0;
const kit = (o: Partial<Approval> = {}): Approval => ({ id: `k${n++}`, kind: "application", title: "Software Engineer at Acme", detail: "", url: `https://jobs.example/${n}`, matchId: null, status: "pending", decidedAt: null, createdAt: "2026-11-29T00:00:00Z", ...o });
const match = (o: Partial<JobMatch> = {}): JobMatch => ({ id: `m${n++}`, key: `key${n}`, title: "Software Engineer", company: "Beta", url: `https://jobs.example/m${n}`, source: "Test", location: "Salt Lake City, UT", role: "Software Engineer", payText: "$100k-$120k", postedAt: "2026-11-29T00:00:00Z", score: 50, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: detect("Software Engineer", "", ""), createdAt: "2026-11-29T00:00:00Z", ...o });
const post = (o: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `p${n++}`, title: "Software Engineer", company: `Co ${n}`, family: "software", seniority: "unstated", mode: "remote", region: "us", payMin: null, payMax: null, states: [], skills: [], yearsMin: null, sources: ["Test"], url: `https://jobs.example/p${n}`, postedAt: null, firstSeen: "2026-11-27", lastSeen: today, ...o }) as TechPosting;
const input = (o: Partial<TopTenInput> = {}): TopTenInput => ({ kits: [], matches: [], perfect: new Set(), postings: [], roles: rolesFrom(["Software Engineer"]), decided: [], gaps: [], rules: DEFAULT_FIT_RULES, today, maxYears: 2, target: 100_000, stage: "early", ...o });

describe("Top 10: the agency penalty on every source", () => {
  it("scores a queued kit at a staffing agency exactly 10 below the same job at a direct employer", () => {
    const t = topTen(input({ kits: [kit({ title: "Software Engineer at Robert Half" }), kit({ title: "Software Engineer at Acme" })] }));
    const by = (c: string) => t.jobs.find((j) => j.company === c)!;
    expect(by("Acme").score - by("Robert Half").score).toBe(10);
    expect(by("Robert Half").why).toContain("a staffing agency posted it");
  });

  it("scores a Good fit at a staffing agency exactly 10 below the same job at a direct employer", () => {
    const t = topTen(input({ matches: [match({ company: "Robert Half" }), match({ company: "Acme" })] }));
    const by = (c: string) => t.jobs.find((j) => j.company === c)!;
    expect(by("Acme").score - by("Robert Half").score).toBe(10);
    expect(by("Robert Half").why).toContain("a staffing agency posted it");
  });
});

const roles = [{ name: "Software Engineer", titles: ["software engineer"] }];
const jobsInput = (postings: TechPosting[], rules?: typeof DEFAULT_FIT_RULES) => ({ postings, today, roles, skills: ["TypeScript"], years: 2, maxYears: 3, rules });

describe("roleJobs: rules and the agency flag", () => {
  it("leaves out a posting that names Salesforce, counts it, and keeps a HubSpot one with its tags", () => {
    const sf = post({ fitFacts: detect("Software Engineer", "Salesforce Apex", "") });
    const hub = post({ fitFacts: detect("Software Engineer", "HubSpot integrations", "") });
    const [row] = roleJobs(jobsInput([sf, hub], DEFAULT_FIT_RULES));
    expect(row!.hiddenByRules).toBe(1);
    expect(row!.matches.map((m) => m.url)).toEqual([hub.url]);
    expect(row!.matches[0]!.ruleFit?.tags.length).toBeGreaterThan(0);
    expect(row!.atLevel).toBe(1);
  });

  it("flags an agency's job", () => {
    const [row] = roleJobs(jobsInput([post({ company: "Robert Half" }), post({ company: "Acme" })], DEFAULT_FIT_RULES));
    expect(Object.fromEntries(row!.matches.map((m) => [m.company, m.agency]))).toEqual({ "Robert Half": true, Acme: false });
  });

  it("changes nothing without rules", () => {
    const sf = post({ fitFacts: detect("Software Engineer", "Salesforce Apex", "") });
    const [row] = roleJobs(jobsInput([sf]));
    expect(row!.hiddenByRules).toBe(0);
    expect(row!.atLevel).toBe(1);
  });
});

describe("broadMarket: rules", () => {
  const opts = { maxYears: 3, target: 100_000, roles: [...ROLE_OPTIONS], skills: [] };
  const sf = () => post({ fitFacts: detect("Software Engineer", "Salesforce Apex", "") });

  it("does not count a posting your rules hide, and says how many", () => {
    const rows = [post(), post(), sf()];
    const withRules = broadMarket(rows, today, { ...opts, rules: DEFAULT_FIT_RULES })!;
    expect(withRules.atLevel).toBe(2);
    expect(withRules.hiddenByRules).toBe(1);
    const without = broadMarket(rows, today, opts)!;
    expect(without.atLevel).toBe(3);
    expect(without.hiddenByRules ?? 0).toBe(0);
  });
});

describe("Scout: no agency penalty (the Top 10 is the one place it applies)", () => {
  it("scores a Robert Half candidate the same as the same one at Acme", () => {
    const raw = (company: string): RawJob => ({ key: company, source: "Remote OK", title: "Software Engineer", company, url: `https://x.example/${company}`, location: "Remote", text: "", postedAt: "2026-11-29T00:00:00Z" });
    const prefs = { roles: rolesFrom(["Software Engineer"]) };
    const now = new Date("2026-11-30T12:00:00Z");
    const ranked = candidates([raw("Robert Half"), raw("Acme")], prefs as never, tasteFrom([]), now, REMOTE_BOARDS);
    const acme = ranked.find((c) => c.company === "Acme")!;
    const agency = ranked.find((c) => c.company === "Robert Half")!;
    expect(acme.score - agency.score).toBe(0);
    const { score: _s, ...bare } = acme;
    expect(scoreCandidate({ ...bare, company: "Robert Half" }, prefs.roles, tasteFrom([]), now)).toBe(agency.score);
  });
});
