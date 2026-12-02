import { describe, expect, it } from "vitest";
import { candidates, roleFor, tasteFrom, type RawJob } from "@/lib/domain/careerAgent";
import { mondayOf } from "@/lib/domain/dates";
import { levelVerdict } from "@/lib/domain/levelPolicy";
import { acceptInsights, eligible, observe, type MentorInput } from "@/lib/domain/mentor";
import { baseTitle, broadBrief, broadMarket, broadObservations, COVERAGE_FLOOR, goalFamilies, MIN_COVERAGE_BASE, openToYou, type BroadMarket } from "@/lib/domain/mentorMarket";
import { ROLE_OPTIONS } from "@/lib/domain/targetRoles";
import { seniorityOf, type TechPosting } from "@/lib/domain/techMarket";
import { westSnapshot } from "@/lib/domain/west";
import { REMOTE_BOARDS } from "@/lib/integrations/jobFeeds";

// Audit of 25 Nov 2026, PR 4: the Career Mentor saw only your target roles' report. It now reads
// the wider market at your level, your pay target and the Western U.S., from the cleaned layer.

const DAY = "2026-11-25";
const ROLES = [...ROLE_OPTIONS];
let n = 0;
const posting = (over: Partial<TechPosting> = {}): TechPosting => ({
  fingerprint: `fp${n++}`,
  title: "Software Engineer",
  company: `Co ${n}`,
  family: "software",
  seniority: "unstated",
  mode: "remote",
  region: "us",
  payMin: null,
  payMax: null,
  states: [],
  skills: [],
  yearsMin: null,
  sources: ["Acme careers"],
  url: `https://example.com/jobs/${n}`,
  postedAt: null,
  firstSeen: DAY,
  lastSeen: DAY,
  ...over,
});
const OPTS = { maxYears: 3, target: 100_000, roles: ROLES, skills: ["Python", "TypeScript"] };
const many = (count: number, over: Partial<TechPosting> = {}) => Array.from({ length: count }, () => posting(over));
const market = (rows: TechPosting[]) => broadMarket(rows, DAY, OPTS)!;

describe("The wider market, as the Career Mentor reads it", () => {
  it("counts jobs you can take: in Utah, or remote and open to the U.S.", () => {
    expect(openToYou({ region: "utah", mode: "onsite" })).toBe(true);
    expect(openToYou({ region: "us", mode: "remote" })).toBe(true);
    expect(openToYou({ region: "global", mode: "remote" })).toBe(true);
    expect(openToYou({ region: "us", mode: "onsite" })).toBe(false);
    expect(openToYou({ region: "unstated", mode: "remote" })).toBe(false);
  });

  it("keeps to your level and your kinds of role, and to this week", () => {
    const b = market([
      posting(),
      posting({ region: "utah", mode: "hybrid", states: ["UT"] }),
      posting({ seniority: "senior" }),
      posting({ yearsMin: 6 }),
      posting({ family: "security", title: "Security Analyst" }),
      posting({ title: "QA Engineer" }),
      posting({ region: "us", mode: "onsite", states: ["NY"] }),
      posting({ lastSeen: "2026-11-10", firstSeen: "2026-11-01" }),
    ]);
    expect(b.atLevel).toBe(2);
    expect(broadMarket([posting({ seniority: "senior" })], DAY, OPTS)).toBeNull();
  });

  it("software and solutions roles always count, whatever the role list says", () => {
    expect([...goalFamilies([{ name: "AI Project Manager", titles: ["ai project manager"] }])]).toEqual(expect.arrayContaining(["software", "solutions"]));
  });

  it("reads pay against your target", () => {
    const b = market([posting({ payMin: 90_000, payMax: 110_000 }), posting({ payMin: 120_000, payMax: 140_000 }), posting({ payMin: 70_000, payMax: 80_000 }), posting()]);
    expect(b).toMatchObject({ atLevel: 4, withPay: 3, payMedian: 100_000, atTarget: 2 });
  });

  it("says which titles your roles do not match, grouped without team, place or level", () => {
    expect(baseTitle("Junior Android Engineer, Platform")).toBe("Android Engineer");
    expect(baseTitle("Android Engineer II (Remote, US)")).toBe("Android Engineer");
    expect(baseTitle("Full Stack Engineer | Atlanta (hybrid) | $110K")).toBe("Full Stack Engineer");
    const b = market([...many(3), posting({ title: "Android Engineer" }), posting({ title: "Junior Android Engineer, Money" }), posting({ title: "iOS Engineer" })]);
    expect(b.matched).toBe(3);
    // A title seen once is not a pattern.
    expect(b.unmatched).toEqual([{ title: "Android Engineer", n: 2 }]);
  });

  it("names the skills the jobs that reach your target ask for, and whether they are yours", () => {
    const paid = { payMin: 110_000, payMax: 130_000 };
    const b = market([posting({ ...paid, skills: ["Python", "AWS"] }), posting({ ...paid, skills: ["AWS"] }), posting({ ...paid }), posting({ payMin: 60_000, payMax: 70_000, skills: ["PHP"] })]);
    expect(b.targetSkillBase).toBe(2);
    expect(b.targetSkills).toEqual([
      { skill: "AWS", share: 1, yours: false },
      { skill: "Python", share: 0.5, yours: true },
    ]);
  });

  it("gives the Western U.S. the Market page's own numbers: remote jobs only (29 Nov 2026)", () => {
    const rows = [
      posting({ region: "us", mode: "remote", states: ["CO"], payMin: 100_000, payMax: 120_000 }),
      posting({ region: "us", mode: "remote", states: ["CO"] }),
      posting({ region: "us", mode: "onsite", states: ["CO"], payMin: 105_000, payMax: 115_000 }),
      posting({ region: "us", mode: "onsite", states: ["NY"] }),
    ];
    const b = market(rows);
    const west = westSnapshot(rows, DAY, { maxYears: 3, target: 100_000, families: goalFamilies(ROLES), remoteOnly: true });
    expect(b.west).toMatchObject({ total: west.total, atTarget: west.atTarget, topState: { name: "Colorado", jobs: 2 } });
    // The in-office Colorado job is not counted.
    expect(b.west.total).toBe(2);
  });
});

const broad = (over: Partial<BroadMarket> = {}): BroadMarket => ({
  day: DAY,
  target: 100_000,
  maxYears: 3,
  families: ["software", "solutions"],
  atLevel: 300,
  withPay: 180,
  payMedian: 135_000,
  atTarget: 150,
  matched: 240,
  unmatched: [],
  targetSkills: [],
  targetSkillBase: 0,
  west: { total: 90, atTarget: 40, topState: { name: "California", jobs: 30 }, first: { title: "Software Engineer", company: "Acme" } },
  ...over,
});

describe("What the Career Mentor raises from the wider market", () => {
  it("points at the Western jobs that reach your target, once a week", () => {
    const [o] = broadObservations(broad(), { proofOpen: false });
    expect(o).toMatchObject({ id: "targeting:west-at-target", area: "targeting", metric: mondayOf(DAY) });
    expect(o!.fact).toContain("90 jobs at your level are open in the Western U.S. this week, and 40 of them state pay that reaches your $100k target");
    expect(o!.fact).toContain("Software Engineer at Acme");
    // Too few to act on, or no target set: nothing.
    expect(broadObservations(broad({ west: { total: 5, atTarget: 2, topState: null, first: null } }), { proofOpen: false })).toEqual([]);
    expect(broadObservations(broad({ target: 0 }), { proofOpen: false })).toEqual([]);
    expect(broadObservations(null, { proofOpen: false })).toEqual([]);
  });

  it("says when your roles miss a large share of the jobs open to you", () => {
    const low = broad({ atLevel: 100, matched: 50, unmatched: [{ title: "Android Engineer", n: 9 }, { title: "iOS Engineer", n: 4 }], west: { total: 0, atTarget: 0, topState: null, first: null } });
    const [o] = broadObservations(low, { proofOpen: false });
    expect(o).toMatchObject({ id: "targeting:role-coverage", metric: mondayOf(DAY) });
    expect(o!.fact).toContain("match 50 of the 100 jobs at your level open to you this week (50%)");
    expect(o!.fact).toContain("Android Engineer (9) and iOS Engineer (4)");
    // At the floor, on a thin base, or with no repeated title: nothing.
    expect(broadObservations({ ...low, matched: 100 * COVERAGE_FLOOR }, { proofOpen: false })).toEqual([]);
    expect(broadObservations({ ...low, atLevel: MIN_COVERAGE_BASE - 1, matched: 10 }, { proofOpen: false })).toEqual([]);
    expect(broadObservations({ ...low, unmatched: [{ title: "Android Engineer", n: 2 }] }, { proofOpen: false })).toEqual([]);
  });

  it("names one skill the target pays for that is not yours, unless a proof project is open", () => {
    const b = broad({ west: { total: 0, atTarget: 0, topState: null, first: null }, targetSkillBase: 40, targetSkills: [{ skill: "Python", share: 0.6, yours: true }, { skill: "AWS", share: 0.4, yours: false }, { skill: "Go", share: 0.3, yours: false }] });
    const [o, ...rest] = broadObservations(b, { proofOpen: false });
    expect(rest).toEqual([]);
    expect(o).toMatchObject({ id: "skills:target-gap:AWS", area: "skills", metric: "40%" });
    expect(o!.fact).toBe("AWS is named by 40% of the 40 jobs at your level that pay $100k or more and list skills, and it is not marked as a skill of yours.");
    expect(broadObservations(b, { proofOpen: true })).toEqual([]);
    expect(broadObservations({ ...b, targetSkillBase: 8 }, { proofOpen: false })).toEqual([]);
  });

  const input = (over: Partial<MentorInput> = {}): MentorInput => ({ today: DAY, slot: "evening", roles: ROLES.map((r) => r.name), applications: [], approvals: [], matches: [], market: null, skills: ["Python"], resumes: null, answersWritten: 9, answersTotal: 9, linkedin: "", plan: 0, prior: [], ...over });

  it("reaches the Mentor's observations, and its memory does not repeat it within the week", () => {
    const first = observe(input({ broad: broad() })).find((o) => o.id === "targeting:west-at-target");
    expect(first).toBeDefined();
    expect(observe(input()).some((o) => o.id.startsWith("targeting:west"))).toBe(false);
    // Said yesterday with this week's metric, and tomorrow's counts differ by a few: still not news.
    const said = { id: "i1", forDate: "2026-11-24", slot: "evening" as const, key: first!.id, area: first!.area, title: "t", body: "b", action: "a", evidence: [], metric: first!.metric, writer: "rules" as const, status: "new" as const, createdAt: "2026-11-24T23:00:00Z" };
    const next = input({ broad: broad({ west: { total: 93, atTarget: 42, topState: null, first: null } }), prior: [said] });
    expect(eligible(next).some((o) => o.id === "targeting:west-at-target")).toBe(false);
  });

  it("lets the model quote the brief's numbers, and only those", () => {
    const b = broad();
    const brief = broadBrief(b);
    expect(brief).toContain("at their level, in software engineering and solutions and sales engineering roles: 300.");
    expect(brief).toContain("180 of those state it, and the middle one pays $135k. 150 reach their $100k target.");
    expect(brief).toContain("Western U.S. (13 states, and remote jobs open from there): 90 at their level, 40 reaching the target; most are in California (30).");
    const i = input({ broad: b });
    const pool = eligible(i);
    const cite = (insight: string) => acceptInsights(i, pool, [{ evidence: ["targeting:west-at-target"], title: "The West has jobs at your target", insight, action: "Apply to two today." }], [brief]);
    expect(cite("The middle job at your level pays $135k, so $100k is a fair ask.")).toHaveLength(1);
    expect(cite("The middle job at your level pays $160k.")).toHaveLength(0);
  });
});

describe("The level check uses the years a feed read from the whole description", () => {
  it("a plain title asking for 6 years is above your level, though the kept text does not say so", () => {
    expect(levelVerdict("Software Engineer", "Join our team.", 3).fit).toBe("check");
    expect(levelVerdict("Software Engineer", "Join our team.", 3, 6)).toMatchObject({ fit: "above", years: 6 });
    expect(levelVerdict("Software Engineer", "Join our team.", 3, 2)).toMatchObject({ fit: "target", years: 2 });
    // What the text itself states still wins.
    expect(levelVerdict("Software Engineer", "2+ years of experience.", 3, 6).fit).toBe("target");
  });

  it("so the Scout no longer brings that job as a match", () => {
    const now = new Date(`${DAY}T18:00:00Z`);
    const job = (company: string, yearsMin?: number): RawJob => ({ key: company, source: "Remote OK", title: "Software Engineer", company, url: `https://example.com/${company}`, location: "Remote (US)", text: "Full-time. Join our team.", postedAt: now.toISOString(), ...(yearsMin === undefined ? {} : { yearsMin }) });
    const c = candidates([job("Two", 2), job("Six", 6), job("Unsaid")], { roles: ROLES, minSalary: 0 }, tasteFrom([]), now, REMOTE_BOARDS);
    expect(c.map((x) => x.company).sort()).toEqual(["Two", "Unsaid"]);
  });
});

describe("Levels and titles the audit found misread", () => {
  it("Staff+, Senior+ and level IV titles are not at your level", () => {
    expect(seniorityOf("Staff+ Software Engineer, Platform Intelligence")).toBe("staff+");
    expect(seniorityOf("Senior+ Software Engineer, Legal Tech")).toBe("senior");
    expect(seniorityOf("Software Development Engineer IV - Windows Instrumentation")).toBe("senior");
    expect(seniorityOf("Software Engineer I")).toBe("junior");
  });

  it("Software Engineer 1 stands for the plain software titles the market uses", () => {
    for (const t of ["Full Stack Engineer", "Full-Stack Developer", "Backend Engineer, Core Technology", "Junior Backend Engineer", "Software Developer", "Software Development Engineer II", "Product Engineer", "Python Engineer"]) expect(roleFor(t, ROLES)?.name, t).toBe("Software Engineer 1");
    // Its excluded words still send a title to its own role, or to none.
    expect(roleFor("Workflow Automation Engineer", ROLES)?.name).not.toBe("Software Engineer 1");
    expect(roleFor("Solutions Engineer", ROLES)?.name).toBe("AI Solutions Engineer");
    // Not your stack: left for you to decide.
    expect(roleFor("Android Engineer", ROLES)).toBeNull();
    expect(roleFor("Frontend Engineer", ROLES)).toBeNull();
  });
});
