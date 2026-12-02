import { describe, expect, it } from "vitest";
import { resumeAdvice } from "@/lib/domain/resumeAdvice";
import type { ResumeScorecard } from "@/lib/domain/resumeScore";

// "What to change first" on the Resumes page (29 Nov 2026).

const card = (over: Partial<ResumeScorecard> = {}): ResumeScorecard => ({
  name: "Solutions Engineer",
  lens: null,
  against: "Solutions Engineer",
  postings: 120,
  score: 60,
  keywords: [
    { skill: "Python", share: 0.4, onResume: true, haveElsewhere: false },
    { skill: "SQL", share: 0.3, onResume: false, haveElsewhere: true },
    { skill: "Salesforce", share: 0.2, onResume: false, haveElsewhere: false },
  ],
  coverage: 0.4,
  headline: { ok: false, wanted: "Solutions Engineer" },
  bullets: { lines: 10, quantified: 3, weak: ["Responsible for onboarding new clients"] },
  words: 520,
  ...over,
});

describe("What to change first", () => {
  it("ranks the changes worth most points first, each with its evidence", () => {
    const advice = resumeAdvice([card()], ["Solutions Engineer", "GTM Engineer"], ["Solutions Engineer"]);
    expect(advice.map((a) => a.kind)).toEqual(["upload", "easy-adds", "headline", "numbers", "gaps", "openings"]);
    expect(advice[0]).toMatchObject({ resume: "GTM Engineer", action: "Upload a resume for GTM Engineer" });
    expect(advice[1]).toMatchObject({ action: "Add SQL to your Solutions Engineer resume", why: "You have it elsewhere, and SQL is in 30% of Solutions Engineer postings.", gain: 15 });
    expect(advice.find((a) => a.kind === "numbers")).toMatchObject({ action: "Add a number to 3 more bullets on your Solutions Engineer resume" });
    expect(advice.find((a) => a.kind === "openings")!.why).toBe('Start with what you built or changed, not "Responsible for onboarding…".');
  });

  it("says nothing about a resume that already does it all", () => {
    const fine = card({ keywords: [{ skill: "Python", share: 0.4, onResume: true, haveElsewhere: false }], headline: { ok: true, wanted: "x" }, bullets: { lines: 10, quantified: 8, weak: [] }, words: 520 });
    expect(resumeAdvice([fine], ["Solutions Engineer"], ["Solutions Engineer"])).toEqual([]);
  });
});
