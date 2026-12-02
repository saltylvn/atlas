// levelFit: the one rule for whether a posting is at your career level, by stage.
import { describe, expect, it } from "vitest";
import { levelFit, stageYears, type LevelPrefs } from "@/lib/domain/levelPolicy";

const E: LevelPrefs = { stage: "early", maxYears: 3, target: 100_000 };
const fit = (p: Parameters<typeof levelFit>[0], prefs: LevelPrefs = E) => levelFit(p, prefs).fit;

describe("levelFit", () => {
  it("senior, staff, manager and level III titles are above", () => {
    for (const title of ["Senior Software Engineer", "Staff Engineer", "Engineering Manager", "Software Engineer III"]) expect(fit({ title })).toBe("above");
  });
  it("a project manager is not a people manager", () => expect(fit({ title: "AI Project Manager" })).not.toBe("above"));
  it("mid-level wording is above for early, target for mid", () => {
    expect(fit({ title: "Mid-Level Software Engineer" })).toBe("above");
    expect(fit({ title: "Mid-Level Software Engineer" }, { ...E, stage: "mid" })).toBe("target");
  });
  it("level II is target for early and above for entry", () => {
    expect(fit({ title: "Software Engineer II" })).toBe("target");
    expect(fit({ title: "Software Engineer II" }, { ...E, stage: "entry" })).toBe("above");
  });
  it("years win over the title", () => {
    const v = levelFit({ title: "Junior Engineer", yearsMin: 5 }, E);
    expect(v.fit).toBe("above");
    expect(v.years).toBe(5);
  });
  it("years against the stage limit", () => {
    expect(fit({ title: "Software Engineer", yearsMin: 3 })).toBe("target");
    expect(fit({ title: "Software Engineer", yearsMin: 4 })).toBe("above");
    expect(fit({ title: "Software Engineer", yearsMin: 5 }, { ...E, stage: "mid" })).toBe("target");
    expect(fit({ title: "Software Engineer", yearsMin: 2 }, { ...E, stage: "entry" })).toBe("above");
  });
  it("reads years from the text", () => expect(fit({ title: "Software Engineer", text: "Requires 6+ years of experience" })).toBe("above"));
  it("reads the seniority field", () => {
    for (const seniority of ["senior", "staff+", "manager"]) expect(fit({ title: "Software Engineer", seniority })).toBe("above");
  });
  it("no level and no years is check", () => {
    const v = levelFit({ title: "Software Engineer" }, E);
    expect(v.fit).toBe("check");
    expect(v.why).toContain("Level not stated");
  });
  it("pay far above target, with no level, is above", () => {
    expect(fit({ title: "Solutions Architect", payMin: 150_000, payMax: 200_000 })).toBe("above");
    expect(fit({ title: "Solutions Architect", payMin: 140_000, payMax: 200_000 })).toBe("check");
    expect(fit({ title: "Solutions Architect", payMin: 150_000, payMax: 200_000 }, { ...E, target: 0 })).toBe("check");
  });
  it("an intern is below, except at entry", () => {
    expect(fit({ title: "Software Engineering Intern" })).toBe("below");
    expect(fit({ title: "Software Engineering Intern" }, { ...E, stage: "entry" })).toBe("target");
  });
  it("senior stage accepts senior titles but not staff", () => {
    expect(fit({ title: "Senior Software Engineer" }, { ...E, stage: "senior" })).toBe("target");
    expect(fit({ title: "Staff Engineer" }, { ...E, stage: "senior" })).toBe("above");
  });
  it("stageYears", () => {
    expect(stageYears("entry", 3)).toBe(1);
    expect(stageYears("early", 3)).toBe(3);
    expect(stageYears("mid", 3)).toBe(5);
    expect(stageYears("senior", 3)).toBeNull();
  });
});
