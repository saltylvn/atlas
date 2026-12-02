import { describe, expect, it } from "vitest";
import { DEFAULT_FIT_RULES, FitRules, fitRulesOf, parseFitRules } from "@/lib/domain/fitRules";
import type { Settings } from "@/lib/domain/types";

// Your fit rules in settings, and what Save accepts (30 Nov 2026).

describe("Your fit rules", () => {
  it("start from the defaults", () => {
    expect(fitRulesOf({} as Settings)).toEqual(DEFAULT_FIT_RULES);
  });

  it("use what you saved", () => {
    expect(fitRulesOf({ fitRules: { cloud: { Azure: "avoid" } } } as unknown as Settings).cloud?.Azure).toBe("avoid");
  });

  it("refuse a level that is not one of the four", () => {
    expect(FitRules.safeParse({ os: { Mac: "maybe" } }).success).toBe(false);
  });

  it("refuse an item that is not in the area's list", () => {
    expect(parseFitRules({ os: { Solaris: "never" } })).toBeNull();
    expect(parseFitRules({ os: { Mac: "must" }, crm: { Salesforce: "never" } })).toEqual({ os: { Mac: "must" }, crm: { Salesforce: "never" } });
  });
});
