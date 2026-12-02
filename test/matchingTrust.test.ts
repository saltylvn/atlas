// The final review's fix wave on "Matching you can trust" (30 Nov 2026): each finding has its tests here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { candidates, scoreCandidate, tasteFrom, type RawJob } from "@/lib/domain/careerAgent";
import { detect, type FitRulesT } from "@/lib/domain/fitRules";
import * as levelPolicy from "@/lib/domain/levelPolicy";
import { FIT_LABEL, levelFit, levelRule } from "@/lib/domain/levelPolicy";
import { observe } from "@/lib/domain/mentor";
import { broadMarket } from "@/lib/domain/mentorMarket";
import { northStarProgress } from "@/lib/domain/northStarProgress";
import { jobTerms, queueLevels, splitAbove } from "@/lib/domain/scoutFocus";
import { REMOTE_BOARDS } from "@/lib/integrations/jobFeeds";
import { rolesFrom } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { Application, Approval, JobMatch } from "@/lib/domain/types";
import { levelCut, westSnapshot } from "@/lib/domain/west";

vi.mock("@/app/actions/level", () => ({ clearAboveLevel: async () => ({ ok: true }) }));

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const TODAY = "2026-11-30";
const kit = (id: string, title: string, detail = ""): Approval => ({ id, kind: "application", title, detail, url: "", matchId: null, status: "pending", decidedAt: null, createdAt: "2026-11-29T00:00:00Z" });
const mentorInput = (approvals: Approval[]) => ({ today: TODAY, slot: "morning", roles: ["Software Engineer 1"], applications: [], approvals, matches: [], market: null, skills: ["TypeScript"], resumes: null, answersWritten: 9, answersTotal: 9, linkedin: "x", plan: 0, prior: [], maxYears: 3 }) as never;

describe("I1: the Clear button only offers what it can clear", () => {
  const kits = [kit("mid", "Mid-Level Software Engineer at Acme"), kit("sen", "Senior Software Engineer at Beta"), kit("ok", "Software Engineer I at Gamma")];

  it("splits queued jobs above your level into the ones the sweep clears and the ones it leaves", () => {
    const s = splitAbove(queueLevels(kits, []));
    expect(s.clear.map((l) => l.kitId)).toEqual(["sen"]);
    expect(s.keep.map((l) => l.kitId)).toEqual(["mid"]);
  });

  it("the card shows the button with the clearable count, and lists the rest as yours to reject", async () => {
    const { LevelNotice } = await import("@/components/LevelNotice");
    const html = renderToStaticMarkup(createElement(LevelNotice, { levels: queueLevels(kits, []), maxYears: 3, stage: "early" }));
    expect(html).toContain("Clear it from the queue");
    expect(html).toContain("reject it yourself in the queue");
    expect(html).toContain("Mid-Level Software Engineer at Acme");
    const onlyMid = renderToStaticMarkup(createElement(LevelNotice, { levels: queueLevels([kits[0]!], []), maxYears: 3, stage: "early" }));
    expect(onlyMid).not.toContain("from the queue</button>");
    expect(onlyMid).not.toMatch(/Clear (it|all)/);
    expect(onlyMid).toContain("reject it yourself in the queue");
  });

  it("the Mentor's action says the same: clear what the button clears, reject the rest yourself", () => {
    const both = observe(mentorInput(kits)).find((o) => o.id === "targeting:queue-above-level")!;
    expect(both.metric).toBe("2");
    expect(both.action).toContain("clear 1 under Your level");
    expect(both.action).toContain("reject it yourself in the Apply Queue");
    const mid = observe(mentorInput([kits[0]!])).find((o) => o.id === "targeting:queue-above-level")!;
    expect(mid.action).not.toContain("under Your level");
    expect(mid.action).toContain("reject it yourself in the Apply Queue");
    // All clearable: the action reads as before.
    const sen = observe(mentorInput([kits[1]!])).find((o) => o.id === "targeting:queue-above-level")!;
    expect(sen.action).toBe("Open the Apply page and clear it under Your level, so today's applications go to roles asking for 3 years or fewer.");
  });
});

describe("I2: the rule sentence matches levelFit", () => {
  it("at early it no longer offers mid-level, and names what is ignored", () => {
    const r = levelRule(3, "early");
    expect(r).not.toContain("to mid-level");
    expect(r).toContain("Ignore titles that say mid-level or level III, senior, staff, lead and manager roles");
    expect(r).toContain("1 to 3 years");
    expect(r).toContain("4 or more years");
    expect(levelFit({ title: "Mid-Level Software Engineer" }, { stage: "early", maxYears: 3, target: 0 }).fit).toBe("above");
  });

  it("entry names mid-level as ignored and internships as kept; mid names level III as kept", () => {
    expect(levelRule(3, "entry")).toMatch(/internships/);
    expect(levelRule(3, "entry")).toMatch(/Ignore level II and above, mid-level/);
    expect(levelFit({ title: "Software Engineer Intern" }, { stage: "entry", maxYears: 3, target: 0 }).fit).toBe("target");
    expect(levelRule(3, "mid")).toContain("level II or III");
    expect(levelFit({ title: "Software Engineer III" }, { stage: "mid", maxYears: 3, target: 0 }).fit).toBe("target");
  });
});

describe("I3: West figures follow the fit rules", () => {
  let n = 0;
  const post = (o: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `w${n++}`, title: "Software Engineer", company: `Co ${n}`, family: "software", seniority: "unstated", mode: "remote", region: "us", payMin: 100_000, payMax: 120_000, states: [], skills: [], yearsMin: 2, sources: ["Test"], url: `https://jobs.example/w${n}`, postedAt: null, firstSeen: "2026-11-29", lastSeen: "2026-11-29", fitFacts: detect("Software Engineer", "", ""), ...o }) as TechPosting;
  const rules: FitRulesT = { crm: { Salesforce: "never" } };
  const sf = () => post({ title: "Salesforce Developer", company: "Hidden Co", fitFacts: detect("Salesforce Developer", "Build on Salesforce.", "") });
  const opts = { maxYears: 3, target: 100_000, families: new Set(["software", "solutions"] as const), remoteOnly: true };

  it("skips and counts postings your rules hide; with no rules nothing changes", () => {
    const rows = [sf(), post()];
    const withRules = westSnapshot(rows, TODAY, { ...opts, rules });
    expect(withRules).toMatchObject({ total: 1, atTarget: 1 });
    expect(withRules.leftOut.rules).toBe(1);
    expect(withRules.jobs.map((j) => j.company)).not.toContain("Hidden Co");
    const without = westSnapshot(rows, TODAY, opts);
    expect(without).toMatchObject({ total: 2, atTarget: 2 });
    expect(without.leftOut.rules).toBe(0);
  });

  it("the Mentor's West line never names a job the rules hide", () => {
    const rows = [sf(), sf(), sf(), post({ title: "Junior Software Engineer", company: "Shown Co" })];
    const b = broadMarket(rows, TODAY, { maxYears: 3, target: 100_000, stage: "early", roles: rolesFrom(["Software Engineer"]), skills: [], rules })!;
    expect(b.west.total).toBe(1);
    expect(b.west.first?.company).toBe("Shown Co");
  });

  it("the Market page passes the rules, and the how-it-is-counted text says so", () => {
    expect(read("app/(app)/(career)/career/market/page.tsx")).toMatch(/westSnapshot\(postings, today, \{[\s\S]*?rules: fitRulesOf\(ctx\.settings\)/);
    expect(read("components/WestMarket.tsx")).toMatch(/fit rules/);
  });
});

describe("I4a: level terms follow the stage", () => {
  it("jobTerms: −40 only for titles above your stage, +20 only at entry and early", () => {
    expect(jobTerms("Software Engineer III", null, false, null, TODAY).score).toBe(-40);
    expect(jobTerms("Software Engineer III", null, false, null, TODAY, "early").score).toBe(-40);
    expect(jobTerms("Software Engineer III", null, false, null, TODAY, "mid").score).toBe(0);
    expect(jobTerms("Senior Software Engineer", null, false, null, TODAY, "senior").score).toBe(0);
    expect(jobTerms("Staff Software Engineer", null, false, null, TODAY, "senior").score).toBe(-40);
    expect(jobTerms("Junior Software Engineer", null, false, null, TODAY, "entry").score).toBe(20);
    expect(jobTerms("Junior Software Engineer", null, false, null, TODAY, "early").score).toBe(20);
    expect(jobTerms("Junior Software Engineer", null, false, null, TODAY, "mid").score).toBe(0);
    expect(jobTerms("Junior Software Engineer", null, false, null, TODAY, "mid").why).not.toContain("entry level");
  });

  it("scoreCandidate: the junior bonus and level III penalty apply only where levelFit agrees", () => {
    const raw: RawJob = { key: "a", source: "Remote OK", title: "Software Engineer", company: "Acme", url: "https://x.example/a", location: "Remote", text: "", postedAt: "2026-11-29T00:00:00Z" };
    const roles = rolesFrom(["Software Engineer"]);
    const now = new Date("2026-11-30T12:00:00Z");
    const [c] = candidates([raw], { roles } as never, tasteFrom([]), now, REMOTE_BOARDS);
    const { score: _s, ...plain } = c!;
    const score = (title: string, stage: levelPolicy.CareerStage) => scoreCandidate({ ...plain, title }, roles, tasteFrom([]), now, 100_000, 3, stage);
    expect(score("Software Engineer III", "early") - score("Software Engineer", "early")).toBe(-15);
    expect(score("Junior Software Engineer", "early") - score("Software Engineer", "early")).toBe(12);
    expect(score("Software Engineer III", "mid")).toBe(score("Software Engineer", "mid"));
    expect(score("Junior Software Engineer", "mid")).toBe(score("Software Engineer", "mid"));
    expect(score("Junior Software Engineer", "entry") - score("Software Engineer", "entry")).toBe(12);
  });
});

describe("I4b: a seniority read from years does not outrank the years", () => {
  const p = { title: "Software Engineer", seniority: "senior" as const, yearsMin: 5, payMin: null, payMax: null };
  it("at stage mid, an unlabelled title asking 5 years is your level on every path", () => {
    expect(levelFit(p, { stage: "mid", maxYears: 3, target: 100_000 }).fit).toBe("target");
    expect(levelCut(p, 3, 100_000, "mid")).toBe("ok");
  });
  it("at stage early it stays above, for its years; a senior seniority with no years is still above", () => {
    expect(levelFit(p, { stage: "early", maxYears: 3, target: 0 })).toMatchObject({ fit: "above", cause: "years" });
    expect(levelFit({ ...p, yearsMin: null }, { stage: "early", maxYears: 3, target: 0 })).toMatchObject({ fit: "above", cause: "title" });
  });
  it("a senior seniority beside fewer years than the market reads as senior came from the title, and still counts", () => {
    // techMarket.levelFrom reads only 5+ years as senior, so "Data Analyst III" with 2 years was senior by its title.
    expect(levelFit({ title: "Data Analyst III", seniority: "senior", yearsMin: 2 }, { stage: "early", maxYears: 3, target: 0 })).toMatchObject({ fit: "above", cause: "title" });
  });
});

describe("I4c: changing the stage never widens what the sweep dismisses", () => {
  const NOW = new Date("2026-11-30T05:10:00Z");
  it("at stage entry the sweep leaves a queued job asking 2 years, and the card does not offer to clear it", async () => {
    const { sweepAboveLevel } = await import("@/lib/levelSweep");
    const store = createMemoryStore(seedState(NOW));
    const job = (key: string, title: string) => ({ key, title, company: `Co ${key}`, url: `https://example.com/${key}`, source: "Test", location: "Remote", role: "Software Engineer", payText: "$105k-$125k", postedAt: "2026-11-29T00:00:00Z", score: 70, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [] }) as Omit<JobMatch, "id" | "createdAt">;
    const [two, senior] = (await store.jobMatches.add([job("a", "Software Engineer"), job("b", "Senior Software Engineer")])) as JobMatch[];
    const twoKit = await store.approvals.create({ kind: "application", title: "Software Engineer at Co a", detail: "Asks for: 2+ years of experience", url: two!.url, matchId: two!.id, status: "pending", decidedAt: null });
    await store.approvals.create({ kind: "application", title: "Senior Software Engineer at Co b", detail: "", url: senior!.url, matchId: senior!.id, status: "pending", decidedAt: null });
    const levels = queueLevels(await store.approvals.list(), [two!, senior!], 3, "entry");
    expect(levels.find((l) => l.kitId === twoKit.id)?.verdict.fit).toBe("above");
    expect(splitAbove(levels).clear.map((l) => l.title)).toEqual(["Senior Software Engineer at Co b"]);
    const r = await sweepAboveLevel(store, { ...(await store.settings.get()), careerStage: "entry" }, "2026-11-30", NOW, "system");
    expect(r.queue).toEqual(["Senior Software Engineer at Co b"]);
    expect((await store.approvals.get(twoKit.id))?.status).toBe("pending");
    expect((await store.jobMatches.get(two!.id))?.status).toBe("new");
  });
});

describe("I5: Readiness never counts variable pay", () => {
  const app = (payText: string): Application => ({ id: payText, company: "Acme", role: "Solutions Engineer", payText, status: "applied", appliedOn: "2026-11-10" }) as Application;
  it("an OTE figure does not reach the target; a base range whose top does, does", () => {
    const p = northStarProgress({ roles: [{ name: "Solutions Engineer", titles: ["solutions engineer"] }], mySkills: [], maxYears: 3, resumeScores: [], today: TODAY, postings: [], applications: [app("OTE $120,000"), app("$80,000 - $105,000")], goals: [] });
    expect(p.pipeline.applied).toBe(1);
  });
});

describe("M1: the agency penalty applies once, in the Top 10", () => {
  it("the Scout's stored score does not take it", () => {
    const raw = (company: string): RawJob => ({ key: company, source: "Remote OK", title: "Software Engineer", company, url: `https://x.example/${company}`, location: "Remote", text: "", postedAt: "2026-11-29T00:00:00Z" });
    const ranked = candidates([raw("Robert Half"), raw("Acme")], { roles: rolesFrom(["Software Engineer"]) } as never, tasteFrom([]), new Date("2026-11-30T12:00:00Z"), REMOTE_BOARDS);
    expect(ranked.find((c) => c.company === "Robert Half")!.score).toBe(ranked.find((c) => c.company === "Acme")!.score);
    expect(read("lib/domain/careerAgent.ts")).not.toContain("AGENCY_PENALTY");
  });
});

describe("M2, M3, M6, M8: labels and leftovers", () => {
  it("the card points to Your targets and the Top 10, and says Level not stated", async () => {
    const { LevelNotice } = await import("@/components/LevelNotice");
    const html = renderToStaticMarkup(createElement(LevelNotice, { levels: queueLevels([kit("c", "Software Engineer at Acme")], []), maxYears: 3, stage: "early" }));
    expect(html).not.toContain("Apply to these 5");
    expect(html).not.toContain("Change the career stage and the years limit in Settings");
    expect(html).toContain("career stage on Your targets");
    expect(html).toContain("Top 10");
    expect(html).toContain("Level not stated");
    expect(html).not.toContain("check the years asked");
    expect(read("lib/domain/levelPolicy.ts")).not.toMatch(/\(Settings: entry, early, mid or senior/);
  });

  it("FIT_LABEL.check is Level not stated", () => {
    expect(FIT_LABEL.check).toBe("Level not stated");
  });

  it("levelPrefsOf is gone, and career.ts has no stray comma", () => {
    expect("levelPrefsOf" in levelPolicy).toBe(false);
    expect(read("lib/agents/career.ts")).not.toContain(", )");
  });
});

