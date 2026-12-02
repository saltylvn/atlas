import { describe, expect, it } from "vitest";
import { areaOf, saltLakeFirst } from "@/lib/domain/saltLake";
import { rolesFrom } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";

// Salt Lake City first on Market's Utah tab (30 Nov 2026).

let n = 0;
const post = (o: Partial<TechPosting> = {}): TechPosting =>
  ({ fingerprint: `p${n++}`, title: `Engineer ${n}`, company: "Co", family: "software", seniority: "junior", mode: "onsite", region: "utah", city: "Salt Lake City", payMin: null, payMax: null, skills: [], sources: ["Test"], url: "https://x.example", postedAt: null, firstSeen: "2026-11-20", lastSeen: "2026-11-29", ...o }) as TechPosting;

describe("Utah areas", () => {
  it("puts Salt Lake County in the Salt Lake area, and Lehi in Utah County", () => {
    expect(["Salt Lake City", "Sandy", "Draper", "West Valley City", "Midvale"].map(areaOf)).toEqual(Array(5).fill("salt-lake"));
    expect(areaOf("Lehi")).toBe("utah-county");
    expect(areaOf("Ogden")).toBe("north");
    expect(areaOf("St. George")).toBe("elsewhere");
    expect(areaOf(null)).toBe("unnamed");
  });
});

describe("Salt Lake City first", () => {
  const active = [
    post({ title: "Senior Engineer", seniority: "senior", firstSeen: "2026-11-28" }),
    post({ title: "Junior Engineer", firstSeen: "2026-11-21" }),
    post({ title: "Newest Engineer", firstSeen: "2026-11-27", city: "Murray" }),
    post({ city: "Lehi" }),
    post({ city: "Provo" }),
    post({ city: null }),
    post({ region: "us", city: null }),
  ];
  const v = saltLakeFirst(active, 2, 100_000, rolesFrom(["Software Engineer"]));

  it("counts Utah jobs by area, the Salt Lake area first, and its share of those naming a city", () => {
    expect(v.areas).toEqual([
      { area: "salt-lake", label: "Salt Lake area", n: 3 },
      { area: "utah-county", label: "Utah County (Lehi to Provo)", n: 2 },
      { area: "unnamed", label: "No city named", n: 1 },
    ]);
    expect(v.total).toBe(3);
    expect(v.share).toBe(3 / 5);
  });

  it("lists the Salt Lake area's jobs in your roles at your level first, then newest", () => {
    const mine = saltLakeFirst(
      [
        post({ title: "Software Engineer", firstSeen: "2026-11-21" }),
        post({ title: "Senior Software Engineer", seniority: "senior", firstSeen: "2026-11-28" }),
        post({ title: "Hardware Development Project Manager", seniority: "unstated", firstSeen: "2026-11-29" }),
        post({ title: "Software Engineer II", yearsMin: 5, firstSeen: "2026-11-27" }),
      ],
      2,
      100_000,
      rolesFrom(["Software Engineer"]),
    );
    expect(mine.jobs.map((j) => [j.posting.title, j.atLevel])).toEqual([
      ["Software Engineer", true],
      ["Hardware Development Project Manager", false],
      ["Senior Software Engineer", false],
      ["Software Engineer II", false],
    ]);
  });

  it("marks no job as fitting when you have no target roles", () => {
    expect(saltLakeFirst(active, 2, 100_000).jobs.every((j) => !j.atLevel)).toBe(true);
  });

  it("marks staffing agencies and lists direct employers first", () => {
    const jobs = saltLakeFirst(
      [post({ title: "Software Engineer", company: "Robert Half", firstSeen: "2026-11-29" }), post({ title: "Software Engineer", company: "Pluralsight", firstSeen: "2026-11-20" })],
      2,
      100_000,
      rolesFrom(["Software Engineer"]),
    ).jobs;
    expect(jobs.map((j) => [j.posting.company, j.agency])).toEqual([
      ["Pluralsight", false],
      ["Robert Half", true],
    ]);
  });

  it("returns every Salt Lake area job, so none hide behind the first ten", () => {
    // 30 Nov 2026: 92 of 105 tied on date and Intermountain's two sat past a cap of ten.
    const many = Array.from({ length: 15 }, (_, i) => post({ title: `Role ${String.fromCharCode(65 + i)}`, firstSeen: "2026-11-30" }));
    const v2 = saltLakeFirst([...many, post({ title: "System Integration Engineer", company: "Intermountain Health", city: "West Valley City", firstSeen: "2026-11-30" })], 2, 100_000);
    expect(v2.jobs).toHaveLength(16);
    expect(v2.jobs.some((j) => j.posting.company === "Intermountain Health")).toBe(true);
  });

  it("shows the Salt Lake area even with no jobs there", () => {
    expect(saltLakeFirst([post({ city: "Lehi" })], 2, 100_000).areas.map((a) => a.area)).toEqual(["salt-lake", "utah-county"]);
  });
});
