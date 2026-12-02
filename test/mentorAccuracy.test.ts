import { describe, expect, it } from "vitest";
import type { RawJob } from "@/lib/domain/careerAgent";
import { eligible, nameKey, observe, type MentorInput, type MentorInsight, type Observation } from "@/lib/domain/mentor";
import { waitStep } from "@/lib/domain/perfectFit";
import { observeTech, withStoredCoverage } from "@/lib/domain/techMarket";

// What the audit of 25 Nov 2026 found in production, kept as tests.

const TODAY = "2026-11-25";
const ROLES = ["AI Automation Engineer", "AI Workflow Engineer", "Agentic Software Engineer"];
const base = (over: Partial<MentorInput> = {}): MentorInput => ({
  today: TODAY,
  slot: "morning",
  roles: ROLES,
  applications: [],
  approvals: [],
  matches: [],
  market: null,
  skills: ["Python"],
  resumes: { names: ["AI Automation Engineering", "AI Workflow Engineering", "Agentic Software Engineering", "Master Resume"], skills: ["Python"] },
  answersWritten: 9,
  answersTotal: 9,
  linkedin: "x",
  plan: 0,
  prior: [],
  ...over,
});
const insight = (over: Partial<MentorInsight>): MentorInsight => ({ id: "i", forDate: TODAY, slot: "morning", key: "k", area: "queue", title: "t", body: "b", action: "a", evidence: [], metric: "1", writer: "rules", status: "new", createdAt: `${TODAY}T15:00:00Z`, ...over });
const seen = (id: string, metric: string): Observation => ({ id, area: "queue", severity: 60, fact: "Three kits are waiting.", action: "Clear the oldest.", metric });

describe("The Career Mentor finds the resume a role names", () => {
  it("treats Engineer and Engineering as the same name, so indexed resumes are not reported missing", () => {
    expect(nameKey("AI Automation Engineering")).toBe(nameKey("AI Automation Engineer"));
    expect(nameKey("Solutions Engineers")).toBe(nameKey("Solution Engineering"));
    expect(nameKey("AI Engineer")).not.toBe(nameKey("AI Automation Engineer"));
    expect(observe(base()).some((o) => o.id === "resume:no-text")).toBe(false);
  });

  it("still says so when a role's resume really is not indexed", () => {
    const o = observe(base({ resumes: { names: ["AI Automation Engineering", "Master Resume"], skills: [] } })).find((x) => x.id === "resume:no-text");
    expect(o?.metric).toBe("AI Workflow Engineer|Agentic Software Engineer");
  });
});

describe("The Career Mentor does not repeat itself", () => {
  const morning = insight({ key: "queue:waiting", metric: "5/3", slot: "morning" });
  const midday = insight({ id: "j", key: "progress:queue:waiting", metric: "5/3", slot: "midday" });

  it("follows up on the morning's priority once: the evening is quiet when midday already said it has not moved", () => {
    const said = eligible(base({ slot: "evening", prior: [midday, morning] }), [seen("queue:waiting", "5/3")]);
    expect(said.some((o) => o.id === "progress:queue:waiting")).toBe(false);
    // The priority itself is not raised again that day either.
    expect(said.some((o) => o.id === "queue:waiting")).toBe(false);
  });

  it("speaks in the evening when the numbers moved since midday, or when midday said nothing", () => {
    const moved = eligible(base({ slot: "evening", prior: [midday, morning] }), [seen("queue:waiting", "4/3")]);
    expect(moved.find((o) => o.id === "progress:queue:waiting")?.fact).toMatch(/^Progress on this morning's priority/);
    const first = eligible(base({ slot: "evening", prior: [morning] }), [seen("queue:waiting", "5/3")]);
    expect(first.find((o) => o.id === "progress:queue:waiting")?.fact).toMatch(/has not moved/);
  });

  it("says a priority is handled once, not at midday and again in the evening", () => {
    const handled = insight({ id: "h", key: "progress:queue:waiting", metric: "handled", slot: "midday" });
    const said = eligible(base({ slot: "evening", prior: [handled, { ...morning, status: "done" }] }), []);
    expect(said.some((o) => o.id === "progress:queue:waiting")).toBe(false);
  });

  it("a perfect fit's waiting time moves in three steps, so the same advice is not new every morning", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(waitStep)).toEqual(["new", "new", "waiting", "waiting", "waiting", "stale", "stale"]);
    const yesterday = insight({ key: "perfect:m1", area: "targeting", metric: "apply-queue/0/waiting", forDate: "2026-11-24", createdAt: "2026-11-24T15:00:00Z" });
    const said = eligible(base({ prior: [yesterday] }), [{ ...seen("perfect:m1", "apply-queue/0/waiting"), area: "targeting" }]);
    expect(said.some((o) => o.id === "perfect:m1")).toBe(false);
  });
});

describe("The data-quality record counts what is stored", () => {
  let n = 0;
  const raw = (title: string, over: Partial<RawJob> = {}): RawJob => ({ key: `k${n++}`, source: "Acme careers", company: "Acme", url: `https://acme.com/jobs/${n}`, location: "Lehi, UT", text: "full time", postedAt: null, ...over, title });

  it("a titles-only sync keeps the pay, skills and level the morning's read found", () => {
    // The morning read, with descriptions: pay and skills on two of three postings.
    const morning = observeTech([raw("Software Engineer", { salaryMin: 120000, salaryMax: 140000, text: "full time. Python and SQL." }), raw("Data Engineer", { salaryMin: 110000, salaryMax: 130000, text: "full time. Python." }), raw("Senior DevOps Engineer")], new Set(), TODAY);
    // A later sync reads the same three by title only.
    const later = observeTech([raw("Software Engineer"), raw("Data Engineer"), raw("Senior DevOps Engineer")], new Set(), TODAY);
    expect(later.quality).toMatchObject({ recorded: 3, withPay: 0, withSkills: 0 });

    const measured = withStoredCoverage(later.quality, later.rows, morning.rows);
    expect(measured).toMatchObject({ recorded: 3, read: 3, withPay: 2, withSkills: 2, levelStated: 1 });
    // Per source too, and never above the tech postings that source gave.
    expect(measured.sources[0]).toMatchObject({ tech: 3, withPay: 2 });
  });

  it("changes nothing when nothing is stored for the run's postings", () => {
    const run = observeTech([raw("Software Engineer", { company: "Zed", salaryMin: 120000, salaryMax: 140000 })], new Set(), TODAY);
    expect(withStoredCoverage(run.quality, run.rows, [])).toEqual(run.quality);
  });
});

describe("The Career Mentor reads gaps against the skills you have now (final review I4)", () => {
  // The Analyst's stored report can be up to 3 days old: a gap it named may be a skill a resume names since.
  const market = (gaps: { skill: string; share: number }[]): MentorInput["market"] => ({ forDate: TODAY, windowDays: 30, total: 40, sources: 3, roles: [], bestFit: null, gaps: gaps.map((g) => ({ ...g, roles: [ROLES[0]!] })), facts: [] });
  const gapsOf = (input: MentorInput) => observe(input).filter((o) => o.id.startsWith("skills:gap:")).map((o) => o.id);
  it("skips a stored gap for a skill you have and uses the next one", () => {
    expect(gapsOf(base({ skills: ["Python", "Docker"], market: market([{ skill: "Docker", share: 0.4 }, { skill: "Terraform", share: 0.3 }]) }))).toEqual(["skills:gap:Terraform"]);
  });
  it("says no gap when every stored gap is a skill you have", () => {
    expect(gapsOf(base({ skills: ["Python", "docker", "Terraform"], market: market([{ skill: "Docker", share: 0.4 }, { skill: "Terraform", share: 0.3 }]) }))).toEqual([]);
  });
});
