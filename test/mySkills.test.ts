import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadMySkills } from "@/lib/agents/mySkills";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { marketReport, type MarketPosting } from "@/lib/domain/market";
import { observe, type MentorInput } from "@/lib/domain/mentor";
import { skillsYouHave } from "@/lib/domain/mySkills";
import { skillEvidence } from "@/lib/domain/portfolio";
import { skillDemand, skillGaps } from "@/lib/domain/skills";

const NOW = new Date("2026-11-30T12:00:00Z");
const TODAY = "2026-11-30";
const ROLES = [{ name: "AI Engineer", keywords: ["ai engineer"] }] as never;

function ctxWith(ticked: string[], mutate?: (store: ReturnType<typeof createMemoryStore>) => void) {
  const state = seedState(NOW);
  state.portfolioRepos = [];
  state.knowledge = [];
  const store = createMemoryStore(state);
  mutate?.(store);
  return { store, settings: { ...state.settings, careerSkills: ticked } };
}

describe("one answer to what skills you have", () => {
  it("names every skill with any evidence once, sorted", () => {
    const ev = skillEvidence([{ name: "atlas", skills: ["Docker"], pushedAt: "2026-11-20" }], ["typescript"], ["TypeScript", "Python"]);
    expect(skillsYouHave(ev)).toEqual(["Docker", "Python", "TypeScript"]);
    expect(skillsYouHave(skillEvidence([], [], []))).toEqual([]);
  });

  it("falls back to the ticked skills with no resumes and no repos", async () => {
    const ctx = ctxWith(["Python", "Go"]);
    const mine = await loadMySkills(ctx as never);
    expect(mine.have).toEqual(["Go", "Python"]);
    expect(mine.ticked).toEqual(["Python", "Go"]);
  });

  it("never throws when a source cannot be read", async () => {
    const ctx = ctxWith(["Python"], (store) => {
      store.knowledge.bySource = () => Promise.reject(new Error("down"));
      store.portfolio.list = () => Promise.reject(new Error("down"));
    });
    expect((await loadMySkills(ctx as never)).have).toEqual(["Python"]);
  });

  it("every market-insight reader takes its skills from the one list", () => {
    const files = [
      "app/(app)/(career)/career/market/page.tsx", "app/(app)/(career)/career/roles/page.tsx", "app/(app)/(career)/career/map/page.tsx",
      "app/(app)/(career)/career/resumes/page.tsx", "app/(app)/growth/page.tsx", "components/ApprovalQueue.tsx",
      "lib/agents/analyst.ts", "lib/agents/positioningMemo.ts", "lib/agents/mentor.ts", "lib/agents/career.ts", "lib/agents/careerMap.ts",
      "lib/agents/resumeCoach.ts", "lib/agents/companyResearch.ts", "lib/agents/briefResearch.ts",
    ];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toContain("careerSkills ?? []");
      expect(/loadMySkills\(|mySkills|\bhave\b/.test(text), f).toBe(true);
    }
  });

  it("the Growth gaps and the market report's gaps agree", () => {
    const evidence = skillEvidence([], ["Kubernetes"], ["Python"]);
    const have = skillsYouHave(evidence);
    const ticked = ["Python"];
    const matches = [1, 2, 3].map(() => ({ role: "AI Engineer", skills: ["Kubernetes", "Python"] }));
    const postings = [1, 2, 3].map((i) => ({ id: `p${i}`, key: `k${i}`, title: "AI Engineer", company: "Co", source: "x", url: "u", location: "", role: "AI Engineer", place: "remote", payMin: null, payMax: null, payUnit: "year", skills: ["Kubernetes", "Python"], postedAt: null, firstSeen: TODAY, lastSeen: TODAY, createdAt: "" })) as MarketPosting[];
    const names = (list: { skill: string }[]) => list.map((g) => g.skill);
    expect(names(skillGaps(skillDemand(matches, ROLES, have)))).not.toContain("Kubernetes");
    expect(names(marketReport(postings, ROLES, have, TODAY).gaps)).not.toContain("Kubernetes");
    expect(names(skillGaps(skillDemand(matches, ROLES, ticked)))).toContain("Kubernetes");
    expect(names(marketReport(postings, ROLES, ticked, TODAY).gaps)).toContain("Kubernetes");
  });
});

describe("the Career Mentor says \"you mark\" only about what you ticked", () => {
  const market = { total: 50, gaps: [], bestFit: null, roles: [{ role: "AI Engineer", postings: 10, coverage: 0.5, topSkills: [{ skill: "Python", share: 0.6 }, { skill: "Docker", share: 0.5 }, { skill: "Terraform", share: 0.4 }] }] } as never;
  const base = (over: Partial<MentorInput>): MentorInput => ({ today: TODAY, slot: "evening", roles: ["AI Engineer"], applications: [], approvals: [], matches: [], market, skills: [], resumes: { names: ["AI Engineer"], skills: [] }, answersWritten: 9, answersTotal: 9, linkedin: `${"I like software and teams. ".repeat(10)}`, plan: 0, prior: [], ...over });
  const ids = (i: MentorInput) => observe(i).map((o) => o.id);

  it("a skill only a repo shows (counted, not ticked) is not called one you mark", () => {
    const out = observe(base({ skills: ["Python", "Docker", "Terraform"], ticked: ["Python"] }));
    expect(out.find((o) => o.id.startsWith("resume:unlisted"))?.id).toBe("resume:unlisted:Python");
    expect(out.map((o) => o.fact).join(" ")).not.toContain("Docker");
    expect(ids(base({ skills: ["Docker", "Terraform"], ticked: [] }))).not.toContain("profile:skills");
    expect(ids(base({ skills: ["Docker", "Terraform"], ticked: [] })).some((id) => id.startsWith("resume:unlisted"))).toBe(false);
  });

  it("a ticked skill missing from the resumes still is", () => {
    expect(ids(base({ skills: ["Docker"], ticked: ["Docker"] }))).toContain("resume:unlisted:Docker");
    expect(ids(base({ skills: ["Docker", "Terraform"], ticked: ["Docker", "Terraform"] }))).toContain("profile:skills");
  });
});
