import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contactForCompany } from "@/lib/domain/career";
import { DEFAULT_FIT_RULES, detect } from "@/lib/domain/fitRules";
import { companyPatch, referralAt, referralsFor, REFERRAL_BONUS, sameCompany } from "@/lib/domain/referrals";
import { rolesFrom } from "@/lib/domain/targetRoles";
import { topTen, type TopTenInput } from "@/lib/domain/topTen";
import type { Contact, JobMatch } from "@/lib/domain/types";

// Referrals (30 Nov 2026): a company on each contact, "you know Sam there" on the Top 10, and who
// you know at your Top 10 companies.

let n = 0;
const c = (o: Partial<Contact> = {}): Contact => ({ id: `c${n++}`, name: "Sam Lee", circle: "network", email: null, phone: null, cadenceDays: 0, lastContactAt: null, birthday: null, notes: "", createdAt: "2026-11-01T00:00:00Z", ...o });
const match = (o: Partial<JobMatch> = {}): JobMatch => ({ id: `m${n++}`, key: `key${n}`, title: "Software Engineer", company: "Acme", url: `https://jobs.example/m${n}`, source: "Test", location: "Salt Lake City, UT", role: "Software Engineer", payText: "$100k-$120k", postedAt: "2026-11-29T00:00:00Z", score: 50, shownOn: "2026-11-29", shownSlot: "morning", rating: 0, status: "new", skills: [], fitFacts: detect("Software Engineer", "", ""), createdAt: "2026-11-29T00:00:00Z", ...o });
const input = (o: Partial<TopTenInput> = {}): TopTenInput => ({ kits: [], matches: [], perfect: new Set(), postings: [], roles: rolesFrom(["Software Engineer"]), decided: [], gaps: [], rules: DEFAULT_FIT_RULES, today: "2026-11-30", maxYears: 2, target: 100_000, stage: "early", ...o });

describe("sameCompany", () => {
  it("ignores case, punctuation and a trailing suffix", () => {
    expect(sameCompany("Acme, Inc.", "acme")).toBe(true);
    expect(sameCompany("Acme Corporation", "ACME co")).toBe(true);
  });
  it("keeps different companies apart", () => {
    expect(sameCompany("Acme", "Acme Robotics")).toBe(false);
    expect(sameCompany("", "Acme")).toBe(false);
  });
});

describe("contactForCompany", () => {
  it("finds a contact by their company", () => {
    const sam = c({ company: "Acme Inc" });
    expect(contactForCompany("Acme", [sam])).toBe(sam);
  });
  it("does not match a different company with a similar name", () => {
    expect(contactForCompany("Acme", [c({ company: "Acme Robotics" })])).toBeUndefined();
  });
  it("still finds a contact whose notes name the company", () => {
    const sam = c({ notes: "works at Acme" });
    expect(contactForCompany("Acme", [sam])).toBe(sam);
  });
});

describe("Top 10 referral", () => {
  const sam = c({ company: "Acme" });
  it("adds the bonus, says who, and names the contact", () => {
    const base = topTen(input({ matches: [match()] })).jobs[0]!;
    const withSam = topTen(input({ matches: [match()], contacts: [sam] })).jobs[0]!;
    expect(withSam.score - base.score).toBe(REFERRAL_BONUS);
    expect(REFERRAL_BONUS).toBe(15);
    expect(withSam.why).toContain("you know Sam there");
    expect(withSam.referral).toEqual({ id: sam.id, name: "Sam" });
  });
  it("gives a job at another company nothing", () => {
    const base = topTen(input({ matches: [match({ company: "Acme Robotics" })] })).jobs[0]!;
    const j = topTen(input({ matches: [match({ company: "Acme Robotics" })], contacts: [sam] })).jobs[0]!;
    expect(j.score).toBe(base.score);
    expect(j.referral).toBeUndefined();
    expect(j.why.join(" ")).not.toContain("you know");
  });
});

describe("Top 10 referral needs the company field", () => {
  it("ignores a contact whose notes only mention the company", () => {
    const notes = c({ notes: "applied to Acme, rejected me" });
    const j = topTen(input({ matches: [match()], contacts: [notes] })).jobs[0]!;
    const base = topTen(input({ matches: [match()] })).jobs[0]!;
    expect(j.score).toBe(base.score);
    expect(j.referral).toBeUndefined();
    expect(j.why.join(" ")).not.toContain("you know");
    expect(referralAt("Acme", [notes])).toBeUndefined();
    expect(referralAt("Acme", [c({ company: "Acme" })])).toBeDefined();
  });
});

describe("companyPatch", () => {
  it("writes no company key for a contact with none and a blank field", () => {
    expect("company" in companyPatch("", null)).toBe(false);
    expect("company" in companyPatch("", undefined)).toBe(false);
  });
  it("writes a typed company", () => {
    expect(companyPatch("Acme", null)).toEqual({ company: "Acme" });
  });
  it("clears an existing company with null", () => {
    expect(companyPatch("", "Acme")).toEqual({ company: null });
  });
});

describe("referralsFor", () => {
  const jobs = [
    { id: "j1", title: "Software Engineer", company: "Acme" },
    { id: "j2", title: "Data Engineer", company: "Acme, Inc." },
    { id: "j3", title: "SRE", company: "Beta" },
  ];
  it("lists each contact at a Top 10 company with their jobs, and skips the rest", () => {
    const sam = c({ company: "Acme" });
    const out = referralsFor(jobs, [sam, c({ name: "Pat", company: "Zed" }), c({ name: "Kim" })]);
    expect(out).toEqual([{ contact: sam, jobs: [jobs[0], jobs[1]] }]);
  });
});

describe("migration", () => {
  it("adds the company column safely", () => {
    expect(readFileSync("supabase/migrations/20261130130000_contact_company.sql", "utf8")).toContain("add column if not exists company text");
  });
});
