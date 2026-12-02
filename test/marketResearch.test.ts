import { describe, expect, it } from "vitest";
import { companiesToResearch, DEFAULT_MODULES, kindOf, MODULES, newsQueries, newsSignals, newTitles, payShifts, rankSignals } from "@/lib/domain/marketResearch";
import type { TargetRole } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { NewsItem } from "@/lib/domain/types";

// The Market Researcher (29 Nov 2026): modules you choose, all free, following your Target Roles.

const TODAY = "2026-11-29";
const ROLES: TargetRole[] = [{ name: "Solutions Engineer", titles: ["solutions engineer", "sales engineer"] }];
let n = 0;
const post = (o: Partial<TechPosting> = {}): TechPosting =>
  ({ fingerprint: `p${n++}`, title: "Solutions Engineer", company: "Acme", family: "solutions", seniority: "mid", mode: "remote", region: "us", payMin: null, payMax: null, skills: [], sources: ["Test"], url: "https://x.example", postedAt: null, firstSeen: "2026-11-01", lastSeen: "2026-11-28", ...o }) as TechPosting;
const news = (title: string, at = "2026-11-27T10:00:00Z"): NewsItem => ({ id: title, topic: "tech", title, url: `https://news.example/${encodeURIComponent(title)}`, source: "Google News", publishedAt: at });

describe("What the Researcher can focus on", () => {
  it("offers five free modules, four on by default", () => {
    expect(MODULES.map((m) => m.id)).toEqual(["company-news", "role-news", "utah-west", "new-titles", "pay-shifts"]);
    expect(MODULES.every((m) => /^Free/.test(m.cost))).toBe(true);
    expect(DEFAULT_MODULES).toEqual(["company-news", "role-news", "new-titles", "pay-shifts"]);
  });

  it("searches news only for the modules you chose, about your companies and roles", () => {
    expect(newsQueries(["company-news"], ["Acme", "Globex"], ROLES).map((q) => q.about)).toEqual(["Acme", "Globex"]);
    expect(newsQueries(["role-news"], ["Acme"], ROLES)[0]!.q).toMatch(/^"Solutions Engineer" .*when:7d$/);
    expect(newsQueries(["new-titles", "pay-shifts"], ["Acme"], ROLES)).toEqual([]);
    expect(newsQueries(["utah-west"], [], ROLES).map((q) => q.about)).toEqual(["Utah", "Western U.S."]);
  });

  it("researches your watched companies first, then the ones hiring most in your roles", () => {
    const postings = [post({ company: "Globex" }), post({ company: "Globex" }), post({ company: "Initech" }), post({ company: "Hooli", title: "Data Analyst", family: "data" })];
    expect(companiesToResearch(["Acme"], postings, ROLES, TODAY)).toEqual(["Acme", "Globex", "Initech"]);
  });
});

describe("Signals", () => {
  it("reads what a headline signals, keeps one story once, and ranks cautions first", () => {
    expect([kindOf("Acme lays off 10% of staff"), kindOf("Globex raises $50M Series B"), kindOf("Initech is hiring 200 engineers"), kindOf("A new product launch")]).toEqual(["caution", "growth", "hiring", "news"]);
    const signals = newsSignals([
      { module: "company-news", about: "Acme", items: [news("Initech is hiring 200 engineers"), news("Acme lays off 10% of staff", "2026-11-26T10:00:00Z")] },
      { module: "role-news", about: "Solutions Engineer", items: [news("Initech is hiring 200 engineers")] },
    ]);
    expect(signals).toHaveLength(2);
    expect(rankSignals(signals)[0]!.kind).toBe("caution");
  });

  it("finds titles near your roles that your lists miss, seen three or more times", () => {
    const postings = [...Array.from({ length: 3 }, () => post({ title: "Customer Engineer" })), post({ title: "Senior Customer Engineer" }), post({ title: "Pre-sales Consultant" }), post({ title: "Solutions Engineer" })];
    const s = newTitles(postings, ROLES, TODAY);
    expect(s.map((x) => x.about)).toEqual(["Customer Engineer"]);
    expect(s[0]!.text).toMatch(/^Customer Engineer: 4 postings this month/);
  });

  it("reports a pay shift of 5% or more on enough postings, and stays quiet otherwise", () => {
    const pay = (lo: number, last: string) => post({ payMin: lo, payMax: lo + 20_000, lastSeen: last });
    const postings = [...Array.from({ length: 5 }, () => pay(120_000, "2026-11-28")), ...Array.from({ length: 5 }, () => pay(100_000, "2026-11-10"))];
    const s = payShifts(postings, ROLES, TODAY);
    expect(s[0]!.text).toMatch(/up 18% this week, \$110k to \$130k/);
    expect(payShifts(postings.slice(0, 4), ROLES, TODAY)).toEqual([]);
  });
});
