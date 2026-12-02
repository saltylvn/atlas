import { describe, expect, it } from "vitest";
import { checkMemo, keepMemos, memoFacts, memoFromDraft, memoSaltLake, MEMOS_KEPT, memoTask, memoTaskOpen, rulesMemo, type Memo, type MemoDraft } from "@/lib/domain/positioningMemo";
import { rolesFrom } from "@/lib/domain/targetRoles";
import type { TopJob } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";
import { memoCases, MEMO_INPUT } from "@/lib/evals/suites/positioningMemo";

// The weekly positioning memo (30 Nov 2026): facts from rules, wording checked in code.

describe("The memo's facts", () => {
  it("states the north star, your roles, IT families, gaps and the Salt Lake area with their figures", () => {
    const f = memoFacts(MEMO_INPUT);
    expect(f.facts[0]).toBe("North star: a well-paid job as an early-career engineer. Your pay target: $110k.");
    expect(f.facts.some((x) => x.startsWith("Target role #1 by fit: Solutions Engineer, score 78 of 100"))).toBe(true);
    expect(f.facts.some((x) => x.includes("Terraform, asked in 22%"))).toBe(true);
    expect(f.facts.some((x) => x.startsWith("Salt Lake area: 41 Utah jobs"))).toBe(true);
    expect(f.aimNames).toEqual(["Solutions Engineer", "DevOps, cloud and infrastructure"]);
  });
});

describe("The rules memo", () => {
  it("aims at your best role, names the gap and puts the Salt Lake area first", () => {
    const m = rulesMemo(MEMO_INPUT);
    expect(m.writer).toBe("rules");
    expect(m.aim).toMatch(/^Aim at Solutions Engineer: score 78 of 100/);
    expect(m.learn).toBe("Learn Terraform: 22% of your roles' postings ask for it.");
    expect(m.where).toMatch(/^Salt Lake area first: 41 Utah jobs/);
    expect(m.watch).toHaveLength(1);
  });

  it("says plainly when there is nothing to go on", () => {
    const m = rulesMemo({ ...MEMO_INPUT, decided: [], odds: [], gaps: [], signals: [] });
    expect(m.aim).toMatch(/^Not enough postings yet/);
    expect(m.watch).toEqual([]);
  });
});

describe("The code judge", () => {
  it("passes every golden case", () => {
    for (const c of memoCases) expect(c.actual(), c.name).toBe(c.expected);
  });

  it("takes each signal's link and date from the facts, never from the model", () => {
    const f = memoFacts(MEMO_INPUT);
    const draft: MemoDraft = { aim: "Aim at Solutions Engineer.", learn: "Learn Terraform this week.", where: "Look in the Salt Lake area.", watch: [{ signal: 0, why: "A Lehi team is growing." }], action: "Apply to two openings." };
    expect(checkMemo(draft, f)).toEqual([]);
    const m = memoFromDraft(draft, f, "2026-11-30");
    expect(m.watch[0]).toEqual({ text: "Weave expands engineering team in Lehi: A Lehi team is growing.", url: "https://news.example/weave", source: "Example News", at: "2026-11-29" });
    expect(m.writer).toBe("model");
  });

  it("names each failed check", () => {
    const f = memoFacts(MEMO_INPUT);
    const failed = checkMemo({ aim: "Aim at nothing 999.", learn: "Learn it now please.", where: "Go to www.example.com", watch: [{ signal: 0, why: "x x" }, { signal: 0, why: "y y" }], action: "Do the thing now." }, f);
    expect(failed).toEqual(["a figure not in the facts: 999", "the same signal twice", "an aim that names none of your roles or IT families", "a link in the wording"]);
  });
});

describe("Keeping memos", () => {
  it("keeps one a day, newest first, at most eight", () => {
    const m = (d: string): Memo => ({ ...rulesMemo(MEMO_INPUT), forDate: d });
    let kept: Memo[] = [];
    for (let i = 1; i <= 10; i++) kept = keepMemos(kept, m(`2026-11-${String(i).padStart(2, "0")}`));
    expect(kept).toHaveLength(MEMOS_KEPT);
    expect(kept[0]!.forDate).toBe("2026-11-10");
    expect(keepMemos(kept, m("2026-11-10")).filter((x) => x.forDate === "2026-11-10")).toHaveLength(1);
  });
});

describe("The memo's Salt Lake openings", () => {
  let n = 0;
  const job = (title: string): TechPosting => ({ fingerprint: `j${n++}`, title, company: "Cricut", family: "software", seniority: "unstated", mode: "onsite", region: "utah", city: "South Jordan", payMin: null, payMax: null, skills: [], sources: ["Test"], url: "https://x.example", postedAt: null, firstSeen: "2026-11-29", lastSeen: "2026-11-30" }) as TechPosting;
  const active = [job("Firmware Engineer"), job("Solutions Engineer"), job("Hardware Development Project Manager")];

  it("come only from your target roles, while the area counts every Utah job", () => {
    const v = memoSaltLake(active, rolesFrom(["Solutions Engineer"]), 2, 100_000);
    expect(v.total).toBe(3);
    expect(v.jobs.map((j) => j.posting.title)).toEqual(["Solutions Engineer"]);
    expect(memoSaltLake(active, [], 2, 100_000).jobs).toEqual([]);
  });

  it("never point to a staffing agency", () => {
    const agency = { ...job("Solutions Engineer"), company: "True Talent Solutions Partners" };
    expect(memoSaltLake([agency], rolesFrom(["Solutions Engineer"]), 2, 100_000).jobs).toEqual([]);
  });
});

describe("The memo's Do this week as a Plan task", () => {
  it("is a one-hour, high-priority career task for today", () => {
    const t = memoTask({ action: "  Apply to the  Solutions Engineer role at Cricut. " }, "2026-11-30");
    expect(t).toMatchObject({ title: "Apply to the Solutions Engineer role at Cricut.", area: "career", priority: "high", day: "2026-11-30", estimateMin: 60, energy: "deep", status: "todo" });
    expect(memoTask({ action: "x".repeat(300) }, "2026-11-30").title).toHaveLength(200);
  });

  it("is not added twice while the first is open", () => {
    expect(memoTaskOpen([{ title: "Apply", status: "todo" }], "Apply")).toBe(true);
    expect(memoTaskOpen([{ title: "Apply", status: "done" }], "Apply")).toBe(false);
  });
});

describe("The memo's skill gaps", () => {
  it("skips a skill under 10% and falls back to a certification", () => {
    const input = { ...MEMO_INPUT, gaps: [{ skill: "Java", share: 0.02, roles: ["Software Engineer"] }], certs: [{ cert: "Security+", n: 13, share: 0.2, payMedian: 120_000, families: ["Security"] }] };
    expect(memoFacts(input).facts.some((f) => f.includes("Java"))).toBe(false);
    expect(rulesMemo(input).learn).toBe("Consider Security+: named in 13 postings at your level.");
  });
});

describe("The memo points at your Top 10 (30 Nov 2026)", () => {
  const job = (company: string, place: string | null) => ({ id: company, source: "fit", title: "Software Engineer", company, url: "https://x.example", place, pay: null, level: null, years: null, postedAt: null, from: "Test", kitId: null, matchId: company, fingerprint: null, role: "Software Engineer", score: 50, why: [], market: [], fit: { hidden: false, reasons: [], adjust: 0, tags: [] } }) as TopJob;

  it("names Top 10 #1 as the action", () => {
    expect(rulesMemo({ ...MEMO_INPUT, top: [job("Pluralsight", "Salt Lake City, UT"), job("Remote Co", "Remote")] }).action).toBe("Apply to Software Engineer at Pluralsight this week.");
  });

  it("prefers the first Salt Lake area job in the ten", () => {
    expect(rulesMemo({ ...MEMO_INPUT, top: [job("Remote Co", "Remote"), job("Pluralsight", "Hybrid · Draper, UT · ~20 min")] }).action).toBe("Apply to Software Engineer at Pluralsight this week.");
  });

  it("falls back to your best role when the ten is empty", () => {
    expect(rulesMemo({ ...MEMO_INPUT, top: [] }).action).toBe("Apply to two Solutions Engineer openings this week.");
  });

  it("lists the ten's first three as facts, not a pick of its own", () => {
    const f = memoFacts({ ...MEMO_INPUT, top: [job("Pluralsight", "Salt Lake City, UT")] });
    expect(f.facts).toContain("Your Top 10 #1: Software Engineer at Pluralsight in Salt Lake City, UT.");
    expect(f.facts.some((x) => x.startsWith("Salt Lake area opening"))).toBe(false);
  });
});
