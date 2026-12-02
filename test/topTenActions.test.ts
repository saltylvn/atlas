import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { detect } from "@/lib/domain/fitRules";
import { planTask } from "@/lib/domain/positioningMemo";
import { matchFromPosting, topJobTask } from "@/lib/domain/topTen";
import type { TechPosting } from "@/lib/domain/techMarket";

// The Top 10's actions: Add to Plan, and Add to Good fits for a Market job (30 Nov 2026).

const p = { fingerprint: "fp1", title: "Software Engineer", company: "Gamma", family: "software", seniority: "junior", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: 90_000, payMax: 110_000, skills: ["TypeScript"], sources: ["Greenhouse"], url: "https://jobs.example/1", postedAt: "2026-11-29T00:00:00Z", firstSeen: "2026-11-29", lastSeen: "2026-11-30", fitFacts: detect("Software Engineer", "HubSpot", "") } as TechPosting;

describe("Top 10 actions", () => {
  it("a Plan task is a one-hour career task for today, titled by the action", () => {
    const t = planTask("Apply to Software Engineer at Pluralsight", "From your Top 10 on Apply.", "2026-11-30");
    expect(t).toMatchObject({ title: "Apply to Software Engineer at Pluralsight", area: "career", estimateMin: 60, day: "2026-11-30", status: "todo" });
  });

  it("names the job in its task", () => {
    expect(topJobTask({ title: "Software Engineer", company: "Pluralsight" }, "2026-11-30").title).toBe("Apply to Software Engineer at Pluralsight");
  });

  it("a Market job added to Good fits keeps a stable key, its facts and its pay", () => {
    const m = matchFromPosting(p, "Software Engineer", "2026-11-30");
    expect(m.key).toBe("market:fp1");
    expect(m).toMatchObject({ title: "Software Engineer", company: "Gamma", role: "Software Engineer", status: "new", rating: 0, shownOn: "2026-11-30", payText: "$90k to $110k", source: "Market · Greenhouse" });
    // Its years ride along: the posting has skills and states none, so null (read, none stated).
    expect(m.fitFacts).toEqual({ ...p.fitFacts, years: null });
  });

  it("Apply shows the Top 10, not the five", () => {
    const page = readFileSync("app/(app)/(career)/career/page.tsx", "utf8");
    expect(page).toContain("<TopTen ");
    expect(page).not.toContain("<TopFive");
  });
});
