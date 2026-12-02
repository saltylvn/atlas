// Every level check goes through levelFit (Atlas in unison, PR 1): the same posting gets the same
// answer in the Western view, the Apply Queue, the Scout and the Top 10.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { notRecorded } from "@/lib/domain/careerAgent";
import { levelOf } from "@/lib/domain/outcomes";
import { searchCriteria } from "@/lib/domain/searchProfile";
import type { JobMatch } from "@/lib/domain/types";
import { DEFAULT_FIT_RULES, detect } from "@/lib/domain/fitRules";
import { aboveLevel, levelFit, levelRule, type LevelPrefs } from "@/lib/domain/levelPolicy";
import { seniorByYears } from "@/lib/domain/scoutFocus";
import { rolesFrom } from "@/lib/domain/targetRoles";
import { topTen, type TopTenInput } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";
import { levelCut } from "@/lib/domain/west";

const E: LevelPrefs = { stage: "early", maxYears: 3, target: 100_000 };
const DOMAIN = join(process.cwd(), "lib/domain");
const source = (file: string) => readFileSync(join(DOMAIN, file), "utf8");

let n = 0;
const post = (o: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `p${n++}`, title: "Software Engineer", company: "Gamma", family: "software", seniority: "unstated", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: null, payMax: null, skills: [], sources: ["Test"], url: `https://jobs.example/p${n}`, postedAt: "2026-11-29T00:00:00Z", firstSeen: "2026-11-29", lastSeen: "2026-11-29", fitFacts: detect("Software Engineer", "", ""), ...o }) as TechPosting;
const input = (o: Partial<TopTenInput> = {}): TopTenInput => ({ kits: [], matches: [], perfect: new Set(), postings: [], roles: rolesFrom(["Software Engineer"]), decided: [], gaps: [], rules: DEFAULT_FIT_RULES, today: "2026-11-30", maxYears: 3, target: 100_000, stage: "early", ...o });

describe("one answer to 'is it above my level?'", () => {
  const cases = [
    { title: "Software Engineer", seniority: "unstated" as const, yearsMin: 4 },
    { title: "Mid-Level Software Engineer", seniority: "unstated" as const, yearsMin: null },
    { title: "Software Engineer", seniority: "junior" as const, yearsMin: 2 },
    { title: "Solutions Architect", seniority: "unstated" as const, yearsMin: null, payMin: 160_000, payMax: 200_000 },
  ];
  for (const c of cases) {
    it(`${c.title} (${c.seniority}, ${c.yearsMin ?? "no"} years)`, () => {
      const p = { payMin: null, payMax: null, ...c };
      const above = levelFit(p, E).fit === "above";
      expect(levelCut(p, 3, 100_000) !== "ok").toBe(above);
      // aboveLevel takes no pay or seniority, so it is held to the cases it can see.
      if (p.payMin === null) expect(aboveLevel(p.title, "", 3, p.yearsMin)).toBe(above);
    });
  }

  it("levelCut names why: pay, years, senior", () => {
    expect(levelCut({ title: "Solutions Architect", seniority: "unstated", yearsMin: null, payMin: 160_000, payMax: 200_000 }, 3, 100_000)).toBe("pay");
    expect(levelCut({ title: "Software Engineer", seniority: "unstated", yearsMin: 4, payMin: null, payMax: null }, 3, 100_000)).toBe("years");
    expect(levelCut({ title: "Software Engineer", seniority: "senior", yearsMin: null, payMin: null, payMax: null }, 3, 100_000)).toBe("senior");
    expect(levelCut({ title: "Software Engineering Intern", seniority: "intern", yearsMin: null, payMin: null, payMax: null }, 3, 100_000)).toBe("intern");
  });

  it("4 years is over the limit of 3 for a posting with no level in its title", () => {
    expect(seniorByYears("Software Engineer", "4+ years of experience")).toBe(true);
    expect(seniorByYears("Software Engineer", "3+ years of experience")).toBe(false);
  });

  it("a junior seniority with no years is at your level", () => {
    expect(levelCut({ seniority: "junior", yearsMin: null, payMin: null, payMax: null, title: "Software Engineer" }, 3, 100_000)).toBe("ok");
  });
});

describe("level III and above at mid and senior stages", () => {
  it("with no years, a level III title is your level; stated years still win", () => {
    for (const stage of ["mid", "senior"] as const) {
      const prefs = { ...E, stage };
      expect(levelFit({ title: "Software Engineer III" }, prefs).fit).toBe("target");
    }
    expect(levelFit({ title: "Software Engineer III" }, { ...E, stage: "mid" }).why).not.toContain("Level not stated");
    expect(levelFit({ title: "Software Engineer III", yearsMin: 8 }, { ...E, stage: "mid" }).fit).toBe("above");
    expect(levelFit({ title: "Software Engineer III" }, E).fit).toBe("above");
  });
});

describe("the stage reaches the Top 10", () => {
  const mid = post({ title: "Mid-Level Software Engineer" });
  it("a mid-level Market posting is in at stage mid and out at stage early", () => {
    expect(topTen(input({ postings: [mid], stage: "mid" })).jobs).toHaveLength(1);
    expect(topTen(input({ postings: [mid], stage: "early" })).jobs).toHaveLength(0);
  });
  it("a Market posting that states neither level nor years ranks exactly 10 below one that states years, and says so", () => {
    const known = post({ title: "Software Engineer", company: "Known", yearsMin: 2 });
    const unknown = post({ title: "Software Engineer", company: "Unknown" });
    const t = topTen(input({ postings: [known, unknown] }));
    const [a, b] = [t.jobs.find((j) => j.company === "Known")!, t.jobs.find((j) => j.company === "Unknown")!];
    expect(b.why.join(" ")).toContain("level not stated");
    expect(a.why.join(" ")).not.toContain("level not stated");
    // The years term (+10) and the unstated term (-10) are the whole difference: 20.
    expect(a.score - b.score).toBe(20);
  });
  it("a Good fit is not marked level-not-stated: the Scout read its level before it kept it", () => {
    const m = (title: string): JobMatch => ({ id: `g${n++}`, key: `k${n}`, title, company: `Co${n}`, url: `https://jobs.example/g${n}`, source: "Test", location: "Remote", role: "Software Engineer", payText: "", postedAt: "2026-11-29T00:00:00Z", score: 50, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: detect("Software Engineer", "", ""), createdAt: "2026-11-29T00:00:00Z" }) as JobMatch;
    const t = topTen(input({ matches: [m("Software Engineer"), m("Software Engineer II")] }));
    const [plain, two] = [t.jobs.find((j) => j.title === "Software Engineer")!, t.jobs.find((j) => j.title === "Software Engineer II")!];
    expect(plain.why.join(" ")).not.toContain("level not stated");
    expect(plain.score).toBe(two.score);
  });
});

describe("one source for the rule", () => {
  it("west and scoutFocus call levelFit; outcomes has no senior regex of its own", () => {
    expect(source("west.ts")).toContain("levelFit(");
    expect(source("scoutFocus.ts")).toContain("levelFit(");
    expect(source("outcomes.ts")).not.toContain("/\\b(senior|sr");
  });
  // These three only strip level words from a title to compare names or roles ("Senior Backend
  // Engineer" and "Backend Engineer" are one role); none of them decides whether a job is at your level.
  const NAME_CLEANERS = ["applications.ts", "marketResearch.ts", "roleLens.ts"];
  it("no file under lib/domain except careerAgent.ts (and the three title cleaners) defines a senior|sr regex", () => {
    const files = readdirSync(DOMAIN).filter((f) => f.endsWith(".ts") && f !== "careerAgent.ts" && !NAME_CLEANERS.includes(f));
    expect(files.filter((f) => /senior\|sr/.test(source(f)))).toEqual([]);
  });
});

describe("the nightly sweep keeps its old scope", () => {
  const NOW = new Date("2026-11-25T05:10:00Z");
  it("at stage early it clears a senior title but not a mid-level one", async () => {
    const { sweepAboveLevel } = await import("@/lib/levelSweep");
    const store = createMemoryStore(seedState(NOW));
    const job = (key: string, title: string) => ({ key, title, company: `Co ${key}`, url: `https://example.com/${key}`, source: "Test", location: "Remote", role: "Software Engineer", payText: "$105k-$125k", postedAt: "2026-11-23T00:00:00Z", score: 70, shownOn: "2026-11-24", shownSlot: "morning", rating: 0, status: "new", skills: [] }) as Omit<JobMatch, "id" | "createdAt">;
    const [mid, senior] = (await store.jobMatches.add([job("a", "Mid-Level Software Engineer"), job("b", "Senior Software Engineer")])) as JobMatch[];
    const kit = (m: JobMatch) => store.approvals.create({ kind: "application", title: `${m.title} at ${m.company}`, detail: "", url: m.url, matchId: m.id, status: "pending", decidedAt: null });
    const midKit = await kit(mid!);
    await kit(senior!);
    const r = await sweepAboveLevel(store, await store.settings.get(), "2026-11-24", NOW, "system");
    expect(r.queue).toEqual(["Senior Software Engineer at Co b"]);
    expect((await store.approvals.get(midKit.id))?.status).toBe("pending");
    expect((await store.jobMatches.get(mid!.id))?.status).toBe("new");
    expect((await store.jobMatches.get(senior!.id))?.status).toBe("dismissed");
  });
});

describe("a level read from a title", () => {
  it("an AI Project Manager is not a people manager; an Engineering Manager is", () => {
    expect(levelOf("AI Project Manager")).toBe("unstated");
    expect(levelOf("Engineering Manager")).toBe("senior");
  });
});

describe("what the Scout records as the market does not depend on your stage", () => {
  it("leaves out only senior, staff, lead and manager titles and non-fits", () => {
    expect(notRecorded("Software Engineer III")).toBe(false);
    expect(notRecorded("Mid-Level Software Engineer")).toBe(false);
    expect(notRecorded("Senior Software Engineer")).toBe(true);
    expect(notRecorded("Technical Recruiter")).toBe(true);
  });
});

describe("the search criteria follow your stage", () => {
  const p = { minSalary: 85_000, targetSalary: 100_000 };
  it("words the level rule for the stage, early by default", () => {
    expect(searchCriteria(p, "mid")).toContain(levelRule(3, "mid"));
    expect(searchCriteria(p)).toContain(levelRule(3, "early"));
  });
});
