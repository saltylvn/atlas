import { describe, expect, it } from "vitest";
import { DEFAULT_FIT_RULES, FIT_AREAS, detect, judge } from "@/lib/domain/fitRules";

// Fit rules (owner's request, 30 Nov 2026): what a posting names per area, judged against
// Must have / Prefer / Prefer to avoid / Never.

describe("What a posting names", () => {
  it("tells HubSpot from Salesforce", () => {
    expect(detect("Integration Engineer", "We use HubSpot and Zapier", "Acme").areas.crm).toEqual([{ name: "HubSpot", alongside: false }]);
  });

  it("marks clouds listed as alternatives", () => {
    const cloud = detect("Cloud Engineer", "Experience with AWS or Azure", "Acme").areas.cloud;
    expect(cloud.map((c) => c.name).sort()).toEqual(["AWS", "Azure"]);
    expect(cloud.every((c) => c.alongside)).toBe(true);
  });

  it("reads Windows only from OS phrases, never the everyday word", () => {
    expect(detect("Engineer", "Windows Server and Active Directory admin", "Acme").areas.os[0]?.name).toBe("Windows");
    expect(detect("Engineer", "flexible working window; laptop provided", "Acme").areas.os).toEqual([]);
  });

  it("knows healthcare from the employer or the words", () => {
    expect(detect("Platform Engineer", "", "Intermountain Health").areas.industry[0]?.name).toBe("Healthcare");
    expect(detect("Engineer", "patient records and clinical systems", "Acme").areas.industry[0]?.name).toBe("Healthcare");
  });

  it("names languages", () => {
    expect(detect("Engineer", "TypeScript and Python services", "Acme").areas.language.map((l) => l.name)).toEqual(["Python", "TypeScript"]);
  });
});

describe("Judging a job against your rules", () => {
  it("hides a Never item and says why", () => {
    const j = judge(detect("X", "Salesforce Apex developer", "Acme"), DEFAULT_FIT_RULES);
    expect(j.hidden).toBe(true);
    expect(j.reasons).toContain("CRM: Salesforce (Never)");
  });

  it("only ranks lower a Never item listed beside an allowed one", () => {
    const j = judge(detect("X", "AWS or Azure", "Acme"), DEFAULT_FIT_RULES);
    expect(j.hidden).toBe(false);
    expect(j.adjust).toBe(10 - 15);
  });

  it("keeps a job when a Must have area is not listed", () => {
    const j = judge(detect("X", "Build APIs", "Acme"), DEFAULT_FIT_RULES);
    expect(j.hidden).toBe(false);
    expect(j.tags.find((t) => t.area === "os")?.listed).toBe(false);
  });

  it("hides a job whose listed OS has none of your Must haves", () => {
    expect(judge(detect("X", "Windows 11 workstation support", "Acme"), DEFAULT_FIT_RULES).hidden).toBe(true);
  });

  it("judges a job with no stored facts from its title, and says it was not checked", () => {
    const j = judge(null, DEFAULT_FIT_RULES, { title: "Salesforce Developer", company: "Acme", skills: [] });
    expect(j.hidden).toBe(true);
    expect(j.tags.every((t) => !t.checked)).toBe(true);
  });

  it("tags every area, in order", () => {
    expect(judge(detect("X", "", "Acme"), DEFAULT_FIT_RULES).tags.map((t) => t.area)).toEqual([...FIT_AREAS]);
  });

  it("tones each item by your rule", () => {
    const tags = judge(detect("X", "AWS, Linux and HubSpot", "Acme"), DEFAULT_FIT_RULES).tags;
    expect(tags.find((t) => t.area === "cloud")?.items).toEqual([{ name: "AWS", tone: "prefer" }]);
    expect(tags.find((t) => t.area === "os")?.items).toEqual([{ name: "Linux", tone: "none" }]);
  });
});
