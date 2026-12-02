import { describe, expect, it } from "vitest";
import { ANALYST_TASK, runAnalyst } from "@/lib/agents/analyst";
import { careerPrefs } from "@/lib/agents/career";
import type { Context } from "@/lib/context";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import type { RawJob } from "@/lib/domain/careerAgent";
import { marketReport, observePostings, type MarketPosting } from "@/lib/domain/market";
import { compareReports, comparisonNote, placeOf, rolePostings, staleLabels } from "@/lib/domain/rolePostings";
import { candidatesBeyond, ROLE_OPTIONS } from "@/lib/domain/targetRoles";
import { observeTech, type TechPosting } from "@/lib/domain/techMarket";

// Audit of 25 Nov 2026, PR 6, step 1: your-roles rows read from the one cleaned table, with the
// role worked out from the title on read. Compared with the stored rows; not used yet.

const DAY = "2026-11-25";
const ROLES = [...ROLE_OPTIONS];
const WATCHED = [...ROLES, ...candidatesBeyond(ROLES)];
const REMOTE = new Set(["Remote OK"]);
let n = 0;
const tech = (over: Partial<TechPosting> = {}): TechPosting => ({ fingerprint: `fp${n++}`, title: "Software Engineer", company: `Co ${n}`, family: "software", seniority: "unstated", mode: "remote", region: "us", payMin: null, payMax: null, city: null, states: [], skills: [], yearsMin: null, sources: ["Remote OK", "Jobicy"], url: `https://example.com/${n}`, postedAt: null, firstSeen: DAY, lastSeen: DAY, ...over });
const raw = (title: string, over: Partial<RawJob> = {}): RawJob => ({ key: `k${n++}`, source: "Remote OK", title, company: `Co ${n}`, url: `https://example.com/jobs/${n}`, location: "Remote (US)", text: "Full-time. Python and SQL.", postedAt: null, ...over });

describe("Where a cleaned posting sits against your search", () => {
  it("remote in the U.S. or beyond is remote; a Utah company is Salt Lake unless the drive is too long", () => {
    expect(placeOf({ region: "us", mode: "remote", city: null })).toBe("remote");
    expect(placeOf({ region: "global", mode: "remote", city: null })).toBe("remote");
    expect(placeOf({ region: "us", mode: "onsite", city: null })).toBe("other");
    expect(placeOf({ region: "utah", mode: "hybrid", city: "Draper" })).toBe("salt-lake");
    expect(placeOf({ region: "utah", mode: "unstated", city: null })).toBe("salt-lake");
    // St. George is hours away: on-site there is out, remote for a company there is in.
    expect(placeOf({ region: "utah", mode: "onsite", city: "St. George" })).toBe("other");
    expect(placeOf({ region: "utah", mode: "remote", city: "St. George" })).toBe("salt-lake");
  });
});

describe("Your-roles rows from the cleaned postings", () => {
  it("reads the role from the title with today's role list, and leaves out what is no role of yours", () => {
    const rows = rolePostings([tech({ title: "Full Stack Engineer, Growth" }), tech({ title: "Solutions Architect" }), tech({ title: "Data Engineer" }), tech({ title: "Security Analyst", family: "security" })], WATCHED);
    expect(rows.map((r) => r.role)).toEqual(["Software Engineer 1", "AI Solutions Engineer", "Data Engineer"]);
  });

  it("carries pay as yearly dollars, the first source, and a readable place", () => {
    const [r] = rolePostings([tech({ region: "utah", mode: "hybrid", city: "Lehi", payMin: 100_000, payMax: 120_000, skills: ["Python"] })], WATCHED);
    expect(r).toMatchObject({ source: "Remote OK", place: "salt-lake", location: "Hybrid · Lehi, UT", payMin: 100_000, payMax: 120_000, payUnit: "year", skills: ["Python"], firstSeen: DAY, lastSeen: DAY });
    expect(rolePostings([tech()], WATCHED)[0]).toMatchObject({ payUnit: "", location: "Remote" });
  });

  it("gives the Analyst the same report as the stored rows, for the same U.S. full-time postings", () => {
    const raws = [raw("Software Engineer"), raw("Software Engineer II", { text: "Full-time. $110,000 - $130,000 a year. Python." }), raw("Solutions Engineer"), raw("Forward Deployed Engineer"), raw("Automation Engineer"), raw("Marketing Manager")];
    const stored = observePostings(raws, WATCHED, REMOTE, DAY).map((p, i): MarketPosting => ({ ...p, id: `m${i}`, createdAt: `${DAY}T00:00:00Z` }));
    const derived = rolePostings(observeTech(raws, REMOTE, DAY).rows, WATCHED);
    const a = marketReport(stored, ROLES, ["Python"], DAY);
    const b = marketReport(derived, ROLES, ["Python"], DAY);
    expect(b.total).toBe(a.total);
    expect(b.roles.map((r) => [r.role, r.postings, r.payMedian, r.reachable])).toEqual(a.roles.map((r) => [r.role, r.postings, r.payMedian, r.reachable]));
    expect(compareReports(a, b, 0).roles.every((r) => r.stored === r.derived)).toBe(true);
  });

  it("differs where it should: a job on two boards counts once, and one outside the U.S. is left out", () => {
    const raws = [raw("Software Engineer", { company: "Acme" }), raw("Software Engineer", { company: "Acme", source: "Jobicy" }), raw("Software Engineer", { company: "Brit Co", location: "London, UK" })];
    expect(observePostings(raws, WATCHED, REMOTE, DAY)).toHaveLength(3);
    expect(rolePostings(observeTech(raws, REMOTE, DAY).rows, WATCHED)).toHaveLength(1);
  });
});

describe("The Analyst, end to end (demo, no model)", () => {
  const NOW = new Date("2026-11-16T16:00:00Z");
  const demo = (): Context => {
    const state = seedState(NOW);
    return { mode: "demo", userId: "demo", store: createMemoryStore(state), settings: state.settings, now: NOW, today: "2026-11-16", time: "09:00" };
  };
  const STEP = "Compare with the cleaned postings (not used yet)";
  const lastRun = async (ctx: Context) => (await ctx.store.agentRuns.recent(10)).find((r) => r.task === ANALYST_TASK && r.status !== "started")!;

  it("records the comparison on its run, and still reports from the stored rows", async () => {
    const ctx = demo();
    const stored = marketReport(await ctx.store.market.since("2000-01-01"), careerPrefs(ctx.settings).roles, ctx.settings.careerSkills ?? [], ctx.today, careerPrefs(ctx.settings).minSalary);
    const res = await runAnalyst(ctx, { trigger: "run-now", honorPause: false, persist: ctx.store });
    if ("missing" in res) throw new Error(res.why);
    expect(res.stored.report.total).toBe(stored.total);
    const step = (await lastRun(ctx)).trace?.find((s) => s.name === STEP);
    expect(step).toMatchObject({ ok: true });
    expect(step!.note).toMatch(new RegExp(`^Stored rows ${stored.total}, cleaned postings \\d+; `));
  });

  it("saves the report all the same when the cleaned postings cannot be read", async () => {
    const ctx = demo();
    ctx.store = { ...ctx.store, techMarket: { ...ctx.store.techMarket, since: () => Promise.reject(new Error("tech_postings unavailable")) } };
    const res = await runAnalyst(ctx, { trigger: "run-now", honorPause: false, persist: ctx.store });
    expect("missing" in res).toBe(false);
    const run = await lastRun(ctx);
    expect(run.status).toBe("succeeded");
    expect(run.trace?.find((s) => s.name === STEP)).toMatchObject({ ok: false, note: "tech_postings unavailable" });
  });
});

describe("The comparison the Analyst records", () => {
  const stored = (role: string): MarketPosting => ({ id: `s${n++}`, key: `k${n}`, title: "Software Engineer", company: `Co ${n}`, source: "Remote OK", url: "https://example.com", location: "Remote", role, place: "remote", payMin: null, payMax: null, payUnit: "", skills: [], postedAt: null, firstSeen: DAY, lastSeen: DAY, createdAt: `${DAY}T00:00:00Z` });

  it("counts stored rows whose role name was retired: the report leaves those out today", () => {
    const rows = [stored("Software Engineer 1"), stored("Software Engineer"), stored("Solutions Engineer"), stored("Data Engineer"), { ...stored("AI Engineer"), lastSeen: "2026-10-01" }];
    expect(staleLabels(rows, WATCHED, "2026-10-26")).toBe(2);
    // The Analyst's report matches names exactly, so the two rows are not in it.
    expect(marketReport(rows, ROLES, [], DAY).total).toBe(1);
  });

  it("is one short line of counts, the largest difference first", () => {
    const a = marketReport([stored("Software Engineer 1"), stored("AI Solutions Engineer")], ROLES, [], DAY);
    const b = marketReport(rolePostings([tech(), tech(), tech({ title: "Backend Engineer" }), tech({ title: "Solutions Engineer" })], WATCHED), ROLES, [], DAY);
    const c = compareReports(a, b, 3);
    expect(c).toMatchObject({ stored: 2, derived: 4, staleLabels: 3 });
    expect(c.roles[0]).toEqual({ role: "Software Engineer 1", stored: 1, derived: 3 });
    const note = comparisonNote(c);
    expect(note).toBe("Stored rows 2, cleaned postings 4; largest differences: Software Engineer 1 1 to 3; best fit the same; 3 stored rows carry a retired role name.");
    expect(note.length).toBeLessThanOrEqual(240);
    expect(comparisonNote(compareReports(a, a, 0))).toBe("Stored rows 2, cleaned postings 2; every role's count is the same; best fit the same.");
  });
});
