import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { targetsOf } from "@/lib/domain/targets";
import type { Settings } from "@/lib/domain/types";

// "Your targets" (30 Nov 2026): one line on Apply and Market saying what every job list is filtered by.

const S = (o: Partial<Settings>) => o as Settings;
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("targetsOf", () => {
  it("reads the owner's defaults: early career, 3 years, the default fit rules", () => {
    const t = targetsOf(S({}), [{ name: "Software Engineer" }]);
    expect(t).toMatchObject({ stage: "early", stageLabel: "Early career", years: 3, roles: ["Software Engineer"] });
    expect(t.rules.never).toEqual(["Windows", "Azure", "Salesforce"]);
    expect(t.rules.must).toEqual(["Mac"]);
    expect(t.rules.prefer).toBe(5);
    expect(t.rules.avoid).toBe(1);
    expect(t.target).toBeGreaterThanOrEqual(0);
  });

  it("has no years limit at the senior stage, and follows the stage rule otherwise", () => {
    expect(targetsOf(S({ careerStage: "senior" }), []).years).toBeNull();
    expect(targetsOf(S({ careerStage: "entry" }), []).years).toBe(1);
    expect(targetsOf(S({ careerStage: "mid", careerMaxYears: 3 }), []).years).toBe(5);
  });
});

describe("the strip is on Apply and Market, and the old five is gone", () => {
  it("both pages render it", () => {
    expect(read("app/(app)/(career)/career/page.tsx")).toContain("<YourTargets ");
    expect(read("app/(app)/(career)/career/market/page.tsx")).toContain("<YourTargets ");
  });

  it("scoutFocus no longer exports topFive", () => {
    expect(read("lib/domain/scoutFocus.ts")).not.toContain("export function topFive");
  });

  it("saving the stage refreshes both pages", () => {
    const src = read("app/actions/resumes.ts");
    expect(src).toContain('revalidatePath("/career")');
    expect(src).toContain('revalidatePath("/career/market")');
  });
});
