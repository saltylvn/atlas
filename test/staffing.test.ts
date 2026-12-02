import { describe, expect, it } from "vitest";
import { isStaffingAgency } from "@/lib/domain/staffing";

// Staffing agencies marked on Market and kept out of the memo (30 Nov 2026).

describe("Staffing agencies", () => {
  it("knows the big firms and the words agencies use in their names", () => {
    for (const c of ["Robert Half", "TEKsystems", "Insight Global", "True Talent Solutions Partners", "Apex Systems", "Wasatch Staffing", "Peak Recruiting LLC", "Summit Talent Solutions"]) expect(isStaffingAgency(c)).toBe(true);
  });

  it("leaves employers alone, including names that only contain a firm's letters", () => {
    for (const c of ["Pluralsight", "Intermountain Health", "Cricut", "Northrop Grumman", "Shays Software", "Mondovi Labs", "", null, undefined]) expect(isStaffingAgency(c)).toBe(false);
  });
});
