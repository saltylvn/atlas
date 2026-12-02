import { describe, expect, it } from "vitest";
import { DEFAULT_FIT_RULES, detect } from "@/lib/domain/fitRules";
import { applyFit } from "@/lib/domain/fitView";

// One way every list applies your fit rules (30 Nov 2026).

const job = (title: string, text: string | null) => ({ title, company: "Acme", skills: [] as string[], fitFacts: text === null ? null : detect(title, text, "") });

describe("Applying your fit rules to a list", () => {
  it("splits shown from hidden and keeps the order", () => {
    const { shown, hidden } = applyFit(
      [job("CRM Engineer", "Salesforce admin"), job("Integration Engineer", "HubSpot workflows"), job("Platform Engineer", null)],
      (j) => j.fitFacts,
      (j) => j,
      DEFAULT_FIT_RULES,
    );
    expect(shown.map((j) => j.title)).toEqual(["Integration Engineer", "Platform Engineer"]);
    expect(hidden.map((j) => j.title)).toEqual(["CRM Engineer"]);
    expect(hidden[0]?.fit.reasons).toContain("CRM: Salesforce (Never)");
  });
});
