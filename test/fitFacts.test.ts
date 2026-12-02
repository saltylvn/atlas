import { describe, expect, it } from "vitest";
import { DEFAULT_FIT_RULES, detect, judge } from "@/lib/domain/fitRules";
import { fromDescription } from "@/lib/integrations/jobFeeds";
import { mergeTech, observeTech, type TechPosting } from "@/lib/domain/techMarket";
import type { RawJob } from "@/lib/domain/careerAgent";

// Fit facts are read from the full description when a job is found, and kept (30 Nov 2026).

const raw = (o: Partial<RawJob> = {}): RawJob => ({ key: "k1", source: "Test", title: "Software Engineer", company: "Acme", url: "https://x.example/1", location: "Salt Lake City, UT", text: "", postedAt: null, ...o });

describe("Fit facts when a job is found", () => {
  it("a feed's description yields them", () => {
    expect(fromDescription("Engineer", "<p>Build on Salesforce and AWS</p>").fitFacts?.areas.crm.map((c) => c.name)).toEqual(["Salesforce"]);
  });

  it("a Market row carries the facts its source read", () => {
    const facts = detect("Software Engineer", "Azure and C#", "");
    const { rows } = observeTech([raw({ fitFacts: facts })], new Set(), "2026-11-30");
    expect(rows[0]?.fitFacts).toEqual(facts);
  });

  it("a titles-only read keeps the facts the detailed read found", () => {
    const facts = detect("X", "HubSpot", "");
    const stored = { fingerprint: "f", sources: ["A"], firstSeen: "2026-11-20", skills: ["Python"], fitFacts: facts } as unknown as TechPosting;
    const row = { fingerprint: "f", sources: ["A"], firstSeen: "2026-11-30", skills: [], fitFacts: detect("X", "", "") } as unknown as TechPosting;
    expect(mergeTech(stored, row).fitFacts).toEqual(facts);
  });

  it("the employer's industry is applied when judged, not stored", () => {
    const j = judge(detect("Platform Engineer", "", ""), DEFAULT_FIT_RULES, { title: "Platform Engineer", company: "Intermountain Health", skills: [] });
    expect(j.tags.find((t) => t.area === "industry")?.items).toEqual([{ name: "Healthcare", tone: "avoid" }]);
  });
});
