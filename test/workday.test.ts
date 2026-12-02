import { describe, expect, it } from "vitest";
import { boardHost, boardUrl, normalize, validSlug } from "@/lib/integrations/jobBoards";
import { assertAllowed } from "@/lib/security/safeFetch";
import { knownUtahPlace, parseWorkdaySlug, postedDate, utahLocations, WORKDAY_SEARCHES, workdayBody, workdayPlace, workdaySlugFrom } from "@/lib/domain/workday";

// Shapes copied from Workday's public job search on 30 Nov 2026 (CHG Healthcare, Northrop Grumman), with made-up jobs.

describe("Workday slugs", () => {
  it("reads a careers address or a slug, and nothing else", () => {
    expect(workdaySlugFrom("https://wgu.wd5.myworkdayjobs.com/External")).toBe("wgu.wd5/external");
    expect(workdaySlugFrom("https://chghealthcare.wd1.myworkdayjobs.com/en-US/External/job/Salt-Lake-City-UT/Staff-AI-Engineer_JR104259-1")).toBe("chghealthcare.wd1/external");
    expect(workdaySlugFrom("octanner.wd501.myworkdayjobs.com/O_C_Tanner")).toBe("octanner.wd501/o_c_tanner");
    expect(workdaySlugFrom("wgu.wd5/external")).toBe("wgu.wd5/external");
    expect(workdaySlugFrom("https://evil.example.com/wgu.wd5.myworkdayjobs.com/External")).toBeNull();
    expect(workdaySlugFrom("wgu")).toBeNull();
  });

  it("reaches only that site's own Workday host", () => {
    expect(parseWorkdaySlug("wgu.wd5/external")).toEqual({ tenant: "wgu", wd: "wd5", site: "external", host: "wgu.wd5.myworkdayjobs.com" });
    expect(boardUrl({ board: "workday", slug: "wgu.wd5/external" })).toBe("https://wgu.wd5.myworkdayjobs.com/wday/cxs/wgu/external/jobs");
    const host = boardHost({ board: "workday", slug: "wgu.wd5/external" })!;
    expect(() => assertAllowed(boardUrl({ board: "workday", slug: "wgu.wd5/external" }), [host])).not.toThrow();
    expect(boardHost({ board: "workday", slug: "../evil" })).toBeNull();
    expect(validSlug("workday", "wgu.wd5/external")).toBe(true);
    expect(validSlug("workday", "wgu")).toBe(false);
    expect(validSlug("greenhouse", "wgu.wd5/external")).toBe(false);
  });
});

describe("Reading a Workday site's Utah jobs", () => {
  const facets = [
    { facetParameter: "jobFamily", values: [{ descriptor: "Engineering", id: "f1", count: 4 }] },
    {
      facetParameter: "locationMainGroup",
      values: [
        { facetParameter: "locationCountry", descriptor: "Location Country", values: [{ descriptor: "United States of America", id: "us", count: 24 }] },
        {
          facetParameter: "locations",
          descriptor: "Locations",
          values: [
            { descriptor: "Fort Lauderdale, FL", id: "fl", count: 5 },
            { descriptor: "Midvale, UT", id: "mid", count: 2 },
            { descriptor: "Remote", id: "rem", count: 11 },
            { descriptor: "Salt Lake City, UT", id: "slc", count: 11 },
            { descriptor: "United States-Utah-Clearfield", id: "clf", count: 9 },
          ],
        },
      ],
    },
  ];

  it("finds the Utah locations in the site's list, and asks for those", () => {
    expect(utahLocations(facets)).toEqual([
      { id: "mid", name: "Midvale, UT" },
      { id: "slc", name: "Salt Lake City, UT" },
      { id: "clf", name: "United States-Utah-Clearfield" },
    ]);
    expect(utahLocations([{ facetParameter: "locations", values: [{ descriptor: "Austin, TX", id: "a" }] }])).toEqual([]);
    expect(JSON.parse(workdayBody(["slc"], 20))).toEqual({ appliedFacets: { locations: ["slc"] }, limit: 20, offset: 20, searchText: "" });
  });

  it("dates and places each job", () => {
    expect(postedDate("Posted Today", "2026-11-30")).toBe("2026-11-30");
    expect(postedDate("Posted Yesterday", "2026-11-30")).toBe("2026-11-29");
    expect(postedDate("Posted 12 Days Ago", "2026-11-30")).toBe("2026-11-18");
    expect(postedDate("Posted 30+ Days Ago", "2026-11-30")).toBe("2026-10-31");
    expect(postedDate(undefined, "2026-11-30")).toBeNull();
    expect(workdayPlace("Salt Lake City, UT", "/job/Salt-Lake-City-UT/X_1", [])).toBe("Salt Lake City, UT");
    expect(workdayPlace("2 Locations", "/job/Midvale-UT/X_1", ["Midvale, UT", "Salt Lake City, UT"])).toBe("Midvale, UT (2 locations)");
    expect(workdayPlace("2 Locations", "/job/Raleigh-NC/X_1", ["Salt Lake City, UT"])).toBe("Salt Lake City, UT (2 locations)");
    expect(workdayPlace("Key Bank Tower", "/job/Key-Bank-Tower/X_1", ["Key Bank Tower", "Lehi"])).toBe("Utah");
  });

  it("knows a tenant's Utah buildings by name, and only that tenant's", () => {
    const imh = [
      {
        facetParameter: "locationMainGroup",
        values: [
          {
            facetParameter: "locations",
            values: [
              { descriptor: "Lake Park Building", id: "lp" },
              { descriptor: "Key Bank Tower", id: "kb" },
              { descriptor: "Intermountain Health LDS Hospital", id: "lds" },
              { descriptor: "Saint Joseph Hospital", id: "sj" },
            ],
          },
        ],
      },
    ];
    expect(utahLocations(imh, "imh")).toEqual([
      { id: "lp", name: "Lake Park Building, West Valley City, UT" },
      { id: "kb", name: "Key Bank Tower, Salt Lake City, UT" },
      { id: "lds", name: "Intermountain Health LDS Hospital, Salt Lake City, UT" },
    ]);
    expect(utahLocations(imh, "keybank")).toEqual([]);
    expect(knownUtahPlace("imh", "Saint Joseph Hospital")).toBeNull();
    expect(workdayPlace("Lake Park Building", "/job/Lake-Park-Building/X_1", [], "imh")).toBe("Lake Park Building, West Valley City, UT");
    expect(workdayPlace("2 Locations", "/job/Key-Bank-Tower/X_1", [], "imh")).toBe("Key Bank Tower, Salt Lake City, UT (2 locations)");
  });

  it("reads the newest jobs, then the newest engineer jobs", () => {
    expect(WORKDAY_SEARCHES.map((s) => s.searchText)).toEqual(["", "engineer"]);
    expect(1 + WORKDAY_SEARCHES.reduce((n, s) => n + s.pages, 0)).toBeLessThanOrEqual(5);
    expect(JSON.parse(workdayBody(["slc"], 0, "engineer")).searchText).toBe("engineer");
  });

  it("turns the read into postings with links on the site itself", () => {
    const raw = normalize(
      "workday",
      {
        utah: ["Salt Lake City, UT"],
        today: "2026-11-30",
        jobs: [
          { title: "Staff AI Engineer", externalPath: "/job/Salt-Lake-City-UT/Staff-AI-Engineer_JR104259-1", locationsText: "Salt Lake City, UT", postedOn: "Posted 3 Days Ago", bulletFields: ["JR104259"] },
          { title: "Odd one", externalPath: "https://evil.example.com/x" },
          { nope: true },
        ],
      },
      "chghealthcare.wd1/external",
    );
    expect(raw).toEqual([
      { id: "JR104259", title: "Staff AI Engineer", url: "https://chghealthcare.wd1.myworkdayjobs.com/external/job/Salt-Lake-City-UT/Staff-AI-Engineer_JR104259-1", location: "Salt Lake City, UT", updatedAt: "2026-11-27T12:00:00.000Z" },
    ]);
    expect(normalize("workday", { utah: [], jobs: [], today: "2026-11-30" }, "not a slug")).toEqual([]);
  });
});
