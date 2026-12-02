import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TOOLS } from "@/lib/mcp/tools";
import type { Application, Approval } from "@/lib/domain/types";
import { CAREER_WINDOWS, loadCareerContext, matchesSince, postingsSince } from "@/lib/agents/careerContext";
import { loadTopTen } from "@/lib/agents/topTen";
import { careerPrefs } from "@/lib/agents/career";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { addDays } from "@/lib/domain/dates";
import { detect, fitRulesOf } from "@/lib/domain/fitRules";
import { stageOf } from "@/lib/domain/levelPolicy";
import { decideRows } from "@/lib/domain/marketDecide";
import { payPrefs } from "@/lib/domain/searchProfile";
import { topTen } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { JobMatch } from "@/lib/domain/types";

// One loader for career data: one set of windows, narrower ones filtered from the loaded set.

const NOW = new Date("2026-11-30T12:00:00Z");
const TODAY = "2026-11-30";
let n = 0;
const match = (shownOn: string): JobMatch => ({ id: `m${n++}`, key: `key${n}`, title: "Software Engineer", company: `Co${n}`, url: `https://jobs.example/m${n}`, source: "Test", location: "Salt Lake City, UT", role: "Software Engineer", payText: "$100k-$120k", postedAt: `${shownOn}T00:00:00Z`, score: 50, shownOn, shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: detect("Software Engineer", "", ""), createdAt: `${shownOn}T00:00:00Z` });
const post = (lastSeen: string): TechPosting => ({ fingerprint: `p${n++}`, title: "Software Engineer", company: `Pco${n}`, family: "software", seniority: "unstated", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: null, payMax: null, skills: [], sources: ["Test"], url: `https://jobs.example/p${n}`, postedAt: `${lastSeen}T00:00:00Z`, firstSeen: lastSeen, lastSeen, fitFacts: detect("Software Engineer", "", "") }) as TechPosting;

function ctxWith(mutate?: (store: ReturnType<typeof createMemoryStore>) => void) {
  const state = seedState(NOW);
  state.jobMatches = [match(addDays(TODAY, -1)), match(addDays(TODAY, -10)), match(addDays(TODAY, -44)), match(addDays(TODAY, -46)), match(addDays(TODAY, -90))];
  state.techPostings = [post(addDays(TODAY, -1)), post(addDays(TODAY, -6)), post(addDays(TODAY, -20)), post(addDays(TODAY, -34)), post(addDays(TODAY, -50))];
  const store = createMemoryStore(state);
  mutate?.(store);
  return { mode: "demo" as const, userId: null, store, settings: state.settings, today: TODAY };
}

describe("loadCareerContext", () => {
  it("loads matches from the last 45 days and postings from the last 35", async () => {
    const c = await loadCareerContext(ctxWith() as never);
    expect(CAREER_WINDOWS).toEqual({ matches: 45, postings: 35, active: 7 });
    expect(c.matches).toHaveLength(3);
    expect(c.matches.every((m) => m.shownOn >= addDays(TODAY, -45))).toBe(true);
    expect(c.postings).toHaveLength(4);
    expect(c.postings.every((p) => p.lastSeen >= addDays(TODAY, -35))).toBe(true);
  });

  it("filters a narrower window from the loaded set", async () => {
    const c = await loadCareerContext(ctxWith() as never);
    expect(matchesSince(c, 14)).toEqual(c.matches.filter((m) => m.shownOn >= addDays(TODAY, -14)));
    expect(matchesSince(c, 14)).toHaveLength(2);
    expect(postingsSince(c, 7)).toEqual(c.postings.filter((p) => p.lastSeen >= addDays(TODAY, -7)));
    expect(postingsSince(c, 7)).toHaveLength(2);
  });

  it("leaves the report null and the decided rows empty when the report cannot be read", async () => {
    const ctx = ctxWith((s) => {
      s.market.latestReport = () => Promise.reject(new Error("down"));
    });
    const c = await loadCareerContext(ctx as never);
    expect(c.report).toBeNull();
    expect(c.decided).toEqual([]);
    expect(c.gaps).toEqual([]);
    expect(c.matches.length).toBeGreaterThan(0);
    expect(c.postings.length).toBeGreaterThan(0);
  });
});

describe("skills are opt-in", () => {
  it("does not read resumes or projects unless asked", async () => {
    let reads = 0;
    const ctx = ctxWith((s) => {
      s.knowledge.bySource = () => {
        reads++;
        return Promise.resolve([]);
      };
      s.portfolio.list = () => {
        reads++;
        return Promise.resolve([]);
      };
    });
    const c = await loadCareerContext(ctx as never);
    expect(c.mySkills).toBeNull();
    expect(reads).toBe(0);
    const withSkills = await loadCareerContext({ ...ctx, settings: { ...ctx.settings, careerSkills: ["Go"] } } as never, { skills: true });
    expect(reads).toBe(2);
    expect(withSkills.mySkills?.have).toContain("Go");
  });
});

describe("a failed read is named", () => {
  it("names approvals when they cannot be read and loads the rest", async () => {
    const ctx = ctxWith((s) => {
      s.approvals.list = () => Promise.reject(new Error("down"));
    });
    const c = await loadCareerContext(ctx as never);
    expect(c.failed).toEqual(["approvals"]);
    expect(c.kits).toEqual([]);
    expect(c.matches).toHaveLength(3);
    expect((await loadCareerContext(ctxWith() as never)).failed).toEqual([]);
  });

  it("apply_queue throws rather than report an empty queue, and names other failed reads", async () => {
    const tool = TOOLS.find((t) => t.name === "apply_queue")!;
    const down = ctxWith((s) => {
      s.approvals.list = () => Promise.reject(new Error("down"));
    });
    await expect(tool.run(down as never, {} as never)).rejects.toThrow();
    const noReport = ctxWith((s) => {
      s.market.latestReport = () => Promise.reject(new Error("down"));
    });
    expect(await tool.run(noReport as never, {} as never)).toMatchObject({ couldNotRead: ["report"] });
    expect(await tool.run(ctxWith() as never, {} as never)).not.toHaveProperty("couldNotRead");
  });

  it("market names a failed report", async () => {
    const tool = TOOLS.find((t) => t.name === "market")!;
    const ctx = ctxWith((s) => {
      s.market.latestReport = () => Promise.reject(new Error("down"));
    });
    expect(await tool.run(ctx as never, {} as never)).toMatchObject({ couldNotRead: ["report"], report: "No report yet." });
  });
});

describe("interview_prep finds an old application's posting", () => {
  const prep = async (matchAge: number, withKit = true, appCompany = "Acme", kitTitle = "Platform Engineer at Acme") => {
    const state = seedState(NOW);
    const m = { ...match(addDays(TODAY, -matchAge)), company: "Acme", title: "Platform Engineer", skills: ["Kubernetes", "Terraform"] };
    state.jobMatches = [m];
    const app = { id: "app-1", company: appCompany, role: "Engineer", appliedOn: addDays(TODAY, -matchAge + 3), createdAt: `${addDays(TODAY, -matchAge + 3)}T00:00:00Z`, status: "interview" } as Application;
    state.applications = [app];
    state.approvals = withKit ? [{ id: "k1", kind: "application", title: kitTitle, detail: "Must know Kubernetes and Terraform", url: "https://x", matchId: m.id, status: "approved", decidedAt: null, createdAt: m.createdAt } as Approval] : [];
    const ctx = { mode: "demo" as const, userId: null, store: createMemoryStore(state), settings: state.settings, today: TODAY };
    const tool = TOOLS.find((t) => t.name === "interview_prep")!;
    return JSON.stringify(await tool.run(ctx as never, { applicationId: "app-1" } as never));
  };
  it("links a match shown 90 days ago, as it links a recent one", async () => {
    const old = await prep(90);
    expect(old).toBe(await prep(10));
    expect(old).not.toBe(await prep(90, false));
  });
  it('links "Acme, Inc." to a kit titled "Software Engineer at Acme" (final review I5)', async () => {
    const linked = JSON.parse(await prep(10, true, "Acme, Inc.", "Software Engineer at Acme")) as { likelyQuestions: string[] };
    const generic = JSON.parse(await prep(10, false, "Acme, Inc.", "Software Engineer at Acme")) as { likelyQuestions: string[] };
    expect(linked.likelyQuestions).not.toEqual(generic.likelyQuestions);
  });
  it("reads only the kits, not the whole career context (final review I5)", () => {
    const src = readFileSync("lib/mcp/tools.ts", "utf8");
    const start = src.indexOf("async function prepFor");
    const body = src.slice(start, src.indexOf("\n}\n", start));
    expect(body).toContain("ctx.store.approvals.list()");
    expect(body).not.toContain("loadCareerContext(");
  });
});

describe("postings are opt-out (final review M1)", () => {
  it("does not read postings with { postings: false }, and leaves them empty", async () => {
    let reads = 0;
    const ctx = ctxWith((s) => {
      const since = s.techMarket.since.bind(s.techMarket);
      s.techMarket.since = (d: string) => {
        reads++;
        return since(d);
      };
    });
    const c = await loadCareerContext(ctx as never, { postings: false });
    expect(reads).toBe(0);
    expect(c.postings).toEqual([]);
    expect(c.failed).toEqual([]);
    expect(c.matches).toHaveLength(3);
    expect((await loadCareerContext(ctx as never)).postings).toHaveLength(4);
    expect(reads).toBe(1);
  });
  it("the Weekly Strategist and Target Roles do not read postings", () => {
    expect(readFileSync("lib/agents/weeklyStrategist.ts", "utf8")).toMatch(/loadCareerContext\([^;]*postings: false/);
    expect(readFileSync("app/(app)/(career)/career/roles/page.tsx", "utf8")).toMatch(/loadCareerContext\(ctx, \{[^}]*postings: false/);
  });
});

describe("Target Roles reads the report once, in one batch (final review M3)", () => {
  it("takes the report from the loaded context and loads it with the other reads", () => {
    const src = readFileSync("app/(app)/(career)/career/roles/page.tsx", "utf8");
    expect(src).not.toContain("market.latestReport(");
    expect(src).toMatch(/Promise\.all\(\[(\s*\/\/[^\n]*)*\s*loadCareerContext\(/);
  });
});

describe("marketData says who reads it (final review M2)", () => {
  it("no longer claims agents do not use it", () => {
    expect(readFileSync("lib/marketData.ts", "utf8")).not.toContain("Agents do not use this");
  });
});

describe("one list from one context", () => {
  it("loadTopTen gives the jobs topTen gives from the loaded context", async () => {
    const ctx = ctxWith();
    const c = await loadCareerContext(ctx as never);
    const pay = payPrefs(ctx.settings);
    const direct = topTen({
      kits: c.kits,
      matches: c.matches,
      perfect: new Set(c.perfect.map((m) => m.id)),
      postings: postingsSince(c, CAREER_WINDOWS.active),
      roles: careerPrefs(ctx.settings).roles,
      decided: decideRows({ today: TODAY, roles: careerPrefs(ctx.settings).roles.map((r) => r.name), market: c.report?.report.roles ?? [], gaps: c.gaps, targetSalary: pay.targetSalary, applications: c.applications }),
      gaps: c.gaps,
      rules: fitRulesOf(ctx.settings),
      today: TODAY,
      maxYears: pay.maxYears,
      target: pay.targetSalary,
      stage: stageOf(ctx.settings),
    });
    const viaLoader = await loadTopTen(ctx as never);
    expect(viaLoader.jobs.map((j) => j.id)).toEqual(direct.jobs.map((j) => j.id));
    const reused = await loadTopTen(ctx as never, c);
    expect(reused.jobs.map((j) => j.id)).toEqual(direct.jobs.map((j) => j.id));
  });
});

describe("one loader (hardening)", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  const files = ["lib/agents/topTen.ts", "lib/agents/positioningMemo.ts", "lib/agents/mentor.ts", "lib/mcp/tools.ts"];
  it("each of the four reads through loadCareerContext", () => {
    for (const f of files) expect(read(f), f).toContain("loadCareerContext(");
  });
  it("none of the four reads matches or the report on its own", () => {
    for (const f of files) {
      const src = read(f);
      expect(src, f).not.toContain("jobMatches.since(");
      expect(src, f).not.toContain("market.latestReport(");
    }
  });
});
