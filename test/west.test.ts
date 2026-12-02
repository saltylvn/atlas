import { describe, expect, it } from "vitest";
import { sourceGroup, WEST_LIST_TAG } from "@/lib/domain/jobSources";
import { statesOf, zoneStates } from "@/lib/domain/places";
import type { Family, TechPosting } from "@/lib/domain/techMarket";
import { UTAH_SEED } from "@/lib/domain/utahSeed";
import { levelCut, westKind, westSnapshot, westStatesOf, WEST_STATES } from "@/lib/domain/west";
import { suggestedWest, WEST_SEED } from "@/lib/domain/westSeed";
import { ADZUNA_WEST_STATES, adzunaUrl, adzunaWestQuery } from "@/lib/integrations/jobFeeds";

const DAY = "2026-11-25";
let n = 0;
const posting = (over: Partial<TechPosting> = {}): TechPosting => ({
  fingerprint: `fp${n++}`,
  title: "Software Engineer",
  company: `Co ${n}`,
  family: "software",
  seniority: "unstated",
  mode: "unstated",
  region: "us",
  payMin: null,
  payMax: null,
  states: [],
  skills: [],
  yearsMin: null,
  sources: ["Acme careers"],
  url: `https://example.com/jobs/${n}`,
  postedAt: null,
  firstSeen: DAY,
  lastSeen: DAY,
  ...over,
});
const OPTS = { maxYears: 3, target: 100_000, families: new Set<Family>(["software", "solutions"]) };

describe("Which jobs are western", () => {
  it("a job that names a western state, on-site or not saying", () => {
    expect(westKind(posting({ states: ["AZ"] }))).toBe("in-state");
    expect(westKind(posting({ states: ["CO", "NY"], mode: "hybrid" }))).toBe("in-state");
    expect(westKind(posting({ states: ["NY"] }))).toBeNull();
  });

  it("on the Market tab (remote only, 29 Nov 2026): in-state office and hybrid jobs are not western at all", () => {
    expect(westKind(posting({ states: ["AZ"] }), true)).toBeNull();
    expect(westKind(posting({ states: ["CO"], mode: "hybrid" }), true)).toBeNull();
    expect(westKind(posting({ mode: "remote", states: ["WA"] }), true)).toBe("remote-west");
    const s = westSnapshot([posting({ states: ["UT"], mode: "onsite" }), posting({ mode: "remote", states: [] })], "2026-11-25", { ...OPTS, remoteOnly: true });
    expect(s.byKind["in-state"]).toBe(0);
  });

  it("a remote job limited to western states, or open across the U.S.", () => {
    expect(westKind(posting({ mode: "remote", states: ["WA", "OR"] }))).toBe("remote-west");
    expect(westKind(posting({ mode: "remote", states: [] }))).toBe("remote-us");
    // Limited to states elsewhere, or open beyond the U.S. (the International tab): not western.
    expect(westKind(posting({ mode: "remote", states: ["TX", "FL"] }))).toBeNull();
    expect(westKind(posting({ mode: "remote", region: "global", states: [] }))).toBeNull();
  });

  it("a Utah job that names only its city is Utah", () => {
    expect(westStatesOf(posting({ region: "utah", states: [] }))).toEqual(["UT"]);
    expect(westKind(posting({ region: "utah", states: [] }))).toBe("in-state");
  });

  it("a location limited to Pacific or Mountain time is open to that zone's states", () => {
    expect(zoneStates("Remote (Pacific Time)")).toEqual(["WA", "OR", "CA", "NV"]);
    expect(statesOf("Remote, MST hours")).toEqual(["UT", "CO", "AZ", "ID", "MT", "WY", "NM"]);
    // A named state wins over a zone, and "PT" or "MT" alone are not read as zones.
    expect(statesOf("Denver, CO (Mountain Time)")).toEqual(["CO"]);
    expect(zoneStates("Remote, PT")).toEqual([]);
    expect(zoneStates("Part-time, MT")).toEqual([]);
  });

  it("reads the state when a note or an alternative follows it", () => {
    expect(statesOf("Austin, TX (Hybrid)")).toEqual(["TX"]);
    expect(statesOf("Seattle, WA or Remote")).toEqual(["WA"]);
    expect(statesOf("Portland, OR (Remote)")).toEqual(["OR"]);
    // Not after a comma: "OR" and "IN" stay ordinary words.
    expect(statesOf("Remote OR (hybrid)")).toEqual([]);
    expect(statesOf("Work IN (our office)")).toEqual([]);
  });
});

describe("No senior roles", () => {
  it("leaves out senior, staff and manager titles, internships, and postings asking for too many years", () => {
    expect(levelCut(posting({ seniority: "senior" }), 3)).toBe("senior");
    expect(levelCut(posting({ seniority: "staff+" }), 3)).toBe("senior");
    expect(levelCut(posting({ seniority: "manager" }), 3)).toBe("senior");
    expect(levelCut(posting({ seniority: "intern" }), 3)).toBe("intern");
    expect(levelCut(posting({ seniority: "unstated", yearsMin: 5 }), 3)).toBe("years");
    expect(levelCut(posting({ seniority: "junior", yearsMin: 2 }), 3)).toBe("ok");
    expect(levelCut(posting({ seniority: "mid" }), 3)).toBe("ok");
  });

  it("reads pay far above your target as senior when the posting states no level and no years", () => {
    const rich = { payMin: 300_000, payMax: 500_000 };
    expect(levelCut(posting(rich), 3, 100_000)).toBe("pay");
    // A stated junior level or stated years settle it, whatever the pay; so does having no target.
    expect(levelCut(posting({ ...rich, seniority: "junior" }), 3, 100_000)).toBe("ok");
    expect(levelCut(posting({ ...rich, yearsMin: 2 }), 3, 100_000)).toBe("ok");
    expect(levelCut(posting(rich), 3, 0)).toBe("ok");
    expect(levelCut(posting({ payMin: 120_000, payMax: 160_000 }), 3, 100_000)).toBe("ok");
  });

  it("counts what it left out, so the view says what it is not showing", () => {
    const s = westSnapshot(
      [posting({ states: ["WA"] }), posting({ states: ["WA"], seniority: "senior" }), posting({ states: ["CA"], seniority: "staff+" }), posting({ states: ["CO"], yearsMin: 8 }), posting({ states: ["AZ"], seniority: "intern" }), posting({ states: ["OR"], family: "security" }), posting({ states: ["NY"] })],
      DAY,
      OPTS,
    );
    expect(s).toMatchObject({ found: 5, total: 1, leftOut: { senior: 2, years: 1, intern: 1, pay: 0, otherFamily: 1 } });
    expect(s.jobs.map((j) => j.states)).toEqual([["WA"]]);
  });
});

describe("The Western U.S. view", () => {
  it("lists jobs at your target first, then pay not stated, then below it; a stated level and the newest first", () => {
    const s = westSnapshot(
      [
        posting({ fingerprint: "none-new", states: ["ID"], firstSeen: "2026-11-25" }),
        posting({ fingerprint: "none-old", states: ["ID"], firstSeen: "2026-11-21" }),
        posting({ fingerprint: "below", states: ["UT"], payMin: 70_000, payMax: 90_000 }),
        posting({ fingerprint: "at", mode: "remote", states: [], payMin: 95_000, payMax: 105_000 }),
        posting({ fingerprint: "above", states: ["WA"], payMin: 120_000, payMax: 140_000 }),
      ],
      DAY,
      OPTS,
    );
    expect(s.jobs.map((j) => j.fingerprint)).toEqual(["above", "at", "none-new", "none-old", "below"]);
    expect(s.jobs.map((j) => j.atTarget)).toEqual([true, true, false, false, false]);
    // Among jobs at your target, one that states a junior level comes before one that states none.
    const leveled = westSnapshot([posting({ fingerprint: "plain", states: ["WA"], payMin: 110_000, payMax: 130_000 }), posting({ fingerprint: "junior", states: ["WA"], seniority: "junior", payMin: 100_000, payMax: 110_000 })], DAY, OPTS);
    expect(leveled.jobs.map((j) => j.fingerprint)).toEqual(["junior", "plain"]);
    expect(s).toMatchObject({ total: 5, withPay: 3, atTarget: 2, payMedian: 100_000, byKind: { "in-state": 4, "remote-west": 0, "remote-us": 1 } });
  });

  it("shows all 13 states, the ones with no jobs included, and the median pay of each", () => {
    const s = westSnapshot([posting({ states: ["CO"], payMin: 100_000, payMax: 120_000 }), posting({ states: ["CO", "AZ"], payMin: 80_000, payMax: 100_000 })], DAY, OPTS);
    expect(s.states).toHaveLength(WEST_STATES.length);
    expect(s.states[0]).toEqual({ code: "CO", name: "Colorado", jobs: 2, withPay: 2, payMedian: 100_000 });
    expect(s.states[1]).toMatchObject({ code: "AZ", jobs: 1 });
    expect(s.states.filter((r) => r.jobs === 0)).toHaveLength(11);
  });

  it("takes at most four jobs from one company, and only postings seen in the last 7 days", () => {
    const many = Array.from({ length: 7 }, () => posting({ company: "Big Board", states: ["WA"] }));
    const s = westSnapshot([...many, posting({ states: ["WA"], lastSeen: "2026-11-10", firstSeen: "2026-11-01" })], DAY, OPTS);
    expect(s.total).toBe(7);
    expect(s.jobs).toHaveLength(4);
    expect(s.more).toBe(3);
  });

  it("counts no job at your target when no target is set", () => {
    const s = westSnapshot([posting({ states: ["WA"], payMin: 250_000, payMax: 270_000 })], DAY, { ...OPTS, target: 0 });
    expect(s.atTarget).toBe(0);
    expect(s.jobs[0]!.atTarget).toBe(false);
  });
});

describe("Western sources", () => {
  it("the western companies list has one entry per board, none already on the Utah list", () => {
    const keys = WEST_SEED.map((c) => `${c.board}:${c.slug}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => UTAH_SEED.some((u) => `${u.board}:${u.slug}` === k))).toEqual([]);
    for (const c of WEST_SEED) expect(c.slug).toMatch(/^[a-z0-9]+$/);
    // A company you watch is read once, as a company board.
    expect(suggestedWest([{ board: "greenhouse", slug: "axon" }]).some((c) => c.slug === "axon")).toBe(false);
  });

  it("its postings are counted as one source, apart from your watchlist", () => {
    expect(sourceGroup(`Axon careers${WEST_LIST_TAG}`)).toBe("Western companies");
    expect(sourceGroup("Axon careers")).toBe("Company boards");
  });

  it("Adzuna is searched once a day for each of 11 western states, alternating the role", () => {
    expect(ADZUNA_WEST_STATES).toHaveLength(11);
    expect([adzunaWestQuery(1), adzunaWestQuery(2)].sort()).toEqual(["software engineer", "solutions engineer"]);
    const url = adzunaUrl("software engineer", { id: "id", key: "key" }, "New Mexico");
    expect(url).toContain("&where=New%20Mexico");
    expect(adzunaUrl("software engineer", { id: "id", key: "key" })).not.toContain("where=");
  });
});
