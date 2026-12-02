import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReachFunnel } from "@/components/ReachFunnel";
import { detect, DEFAULT_FIT_RULES } from "@/lib/domain/fitRules";
import { observe, type MentorInput } from "@/lib/domain/mentor";
import { FUNNEL_DAYS, reachFunnel } from "@/lib/domain/reachFunnel";
import { rolesFrom } from "@/lib/domain/targetRoles";
import { topTen } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";

// Your reachable market: ten postings seen this week, narrowed by stage, roles, fit rules and pay.

const DAY = "2026-11-30";
const ROLES = rolesFrom(["Software Engineer"]);
let n = 0;
const posting = (over: Partial<TechPosting> = {}): TechPosting => {
  const title = over.title ?? "Software Engineer";
  return {
    fingerprint: `fp${n++}`,
    title,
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
    fitFacts: detect(title, "", `Co ${n}`),
    sources: ["Acme careers"],
    url: `https://example.com/jobs/${n}`,
    postedAt: null,
    firstSeen: DAY,
    lastSeen: DAY,
    ...over,
  };
};

const week = (): TechPosting[] => [
  ...["Senior Software Engineer", "Staff Software Engineer", "Principal Software Engineer", "Senior Software Engineer II"].map((title) => posting({ title })),
  // At level, not in a target role.
  posting({ title: "Account Executive" }),
  posting({ title: "Sales Operations Analyst" }),
  // In a target role: one names Salesforce (Never), then pay.
  posting({ title: "Software Engineer", fitFacts: detect("Software Engineer", "Salesforce", "Acme") }),
  posting({ title: "Software Engineer", payMin: 80_000, payMax: 105_000 }),
  posting({ title: "Software Engineer", payMin: 70_000, payMax: 90_000 }),
  posting({ title: "Software Engineer" }),
];

const run = (over: Partial<Parameters<typeof reachFunnel>[0]> = {}) => reachFunnel({ postings: week(), today: DAY, stage: "early", maxYears: 3, target: 100_000, roles: ROLES, rules: DEFAULT_FIT_RULES, ...over });

describe("reachFunnel", () => {
  it("counts what is left and what each step removes", () => {
    const f = run();
    expect(f.steps.map((s) => [s.id, s.left, s.removed])).toEqual([["all", 10, 0], ["stage", 6, 4], ["roles", 4, 2], ["rules", 3, 1], ["pay", 1, 1]]);
    expect(f.noPayStated).toBe(1);
    expect(f.biggest).toBe("stage");
    expect(f.emptiedAt).toBeNull();
  });
  it("says why, with the commonest reason and its count", () => {
    const f = run();
    expect(f.steps[1]!.why).toBe("4 senior or above");
    expect(f.steps[3]!.why).toBe("1 by CRM: Salesforce (Never)");
  });
  it("uses the labels of the steps", () => {
    expect(run().steps.map((s) => s.label)).toEqual(["All postings this week", "At your stage (Early career)", "In your target roles", "Pass your fit rules", "Reach your pay target"]);
  });
  it("counts only postings seen in the last 7 days", () => {
    expect(FUNNEL_DAYS).toBe(7);
    const f = run({ postings: [...week(), posting({ lastSeen: "2026-11-20" }), posting({ lastSeen: "2026-11-23" })] });
    expect(f.steps[0]!.left).toBe(10);
  });
  it("with no target roles, empties at roles and never throws", () => {
    const f = run({ roles: [] });
    expect(f.steps[2]!.left).toBe(0);
    expect(f.emptiedAt).toBe("roles");
    expect(f.steps.slice(3).map((s) => s.left)).toEqual([0, 0]);
  });
  it("with no pay target, the pay step removes nothing and says so", () => {
    const f = run({ target: 0 });
    const pay = f.steps[4]!;
    expect(pay.removed).toBe(0);
    expect(pay.left).toBe(3);
    expect(pay.why).toMatch(/no pay target/i);
  });
  it("has no biggest filter when nothing was removed", () => {
    const f = run({ postings: [posting()], target: 0 });
    expect(f.biggest).toBeNull();
  });
  it("breaks a tie for biggest in favor of the earlier step", () => {
    const f = run({ postings: [posting({ title: "Senior Software Engineer" }), posting({ title: "Account Executive" })], target: 0 });
    expect(f.biggest).toBe("stage");
  });
  it("handles an empty week", () => {
    const f = run({ postings: [] });
    expect(f.steps.map((s) => s.left)).toEqual([0, 0, 0, 0, 0]);
    expect(f.biggest).toBeNull();
  });
});

describe("the pay step and an empty funnel (final review I2)", () => {
  const sw = (over: Partial<TechPosting> = {}) => posting({ title: "Software Engineer", ...over });
  it("is not emptied at pay while postings that state no pay are left", () => {
    const f = run({ postings: [sw(), sw(), sw({ payMin: 60_000, payMax: 80_000 })] });
    expect(f.steps[4]!.left).toBe(0);
    expect(f.noPayStated).toBe(2);
    expect(f.emptiedAt).toBeNull();
  });
  it("is emptied at pay when every posting left states pay below your target", () => {
    expect(run({ postings: [sw({ payMin: 60_000, payMax: 80_000 })] }).emptiedAt).toBe("pay");
  });
  it("words the empty line with the step's name in quotes", () => {
    const html = renderToStaticMarkup(createElement(ReachFunnel, { f: run({ roles: [] }) }));
    expect(html).toContain("Nothing is left after the step &quot;In your target roles&quot;.");
  });
});

describe("the pay row adds up, and the first row names its scope (final review I3)", () => {
  it("puts the no-pay count on the pay row and nowhere else", () => {
    const html = renderToStaticMarkup(createElement(ReachFunnel, { f: run() }));
    expect(html).toContain("1 reach it · 1 state no pay, not counted against you");
    expect(html).not.toContain("more state no pay");
    expect(html.match(/state no pay/g)).toHaveLength(1);
  });
  it("with no pay target, counts nothing twice: the row says no target is set and does not split its left", () => {
    // With no target, the pay row's left already includes the postings that state no pay.
    const html = renderToStaticMarkup(createElement(ReachFunnel, { f: run({ target: 0 }) }));
    expect(html).toContain("No pay target is set, so this step removes nothing");
    expect(html).not.toContain("state no pay");
  });
  it("names the tab's scope in the first row when given one", () => {
    expect(run({ scope: "Utah" }).steps[0]!.label).toBe("All Utah postings this week");
    expect(run().steps[0]!.label).toBe("All postings this week");
  });
  it("the Market page passes the current view's name", () => {
    const src = readFileSync("app/(app)/(career)/career/market/page.tsx", "utf8");
    expect(src).toMatch(/reachFunnel\(\{[^}]*scope: /);
  });
});

describe("the Mentor no longer repeats the funnel (final review I1)", () => {
  it("has no market:funnel observation and reads no funnel", () => {
    const input: MentorInput = { today: DAY, slot: "evening", roles: ["Software Engineer"], applications: [], approvals: [], matches: [], market: null, skills: [], resumes: null, answersWritten: 9, answersTotal: 9, linkedin: "", plan: 0, prior: [] };
    expect(observe(input).some((o) => o.id === "market:funnel")).toBe(false);
    expect(readFileSync("lib/domain/mentor.ts", "utf8")).not.toContain("market:funnel");
    expect(readFileSync("lib/agents/mentor.ts", "utf8")).not.toContain("reachFunnel");
  });
});

describe("one boundary for this week (final review M4)", () => {
  it("a posting last seen 7 days ago is in neither the funnel's first row nor the Top 10's Market pool", () => {
    const old = posting({ title: "Software Engineer", lastSeen: "2026-11-23", firstSeen: "2026-11-20" });
    const fresh = posting({ title: "Software Engineer", lastSeen: "2026-11-24", firstSeen: "2026-11-20" });
    expect(run({ postings: [old, fresh], target: 0 }).steps[0]!.left).toBe(1);
    const t = topTen({ kits: [], matches: [], perfect: new Set(), postings: [old, fresh], roles: ROLES, decided: [], gaps: [], rules: DEFAULT_FIT_RULES, today: DAY, maxYears: 3, target: 0, stage: "early" });
    const market = t.jobs.filter((j) => j.source === "market").map((j) => j.id);
    expect(market).toEqual([fresh.fingerprint]);
  });
});
