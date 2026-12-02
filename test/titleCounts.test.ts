import { describe, expect, it } from "vitest";
import { busiest, titleCounts } from "@/lib/domain/titleCounts";

// How many recent postings each job title matches, for the title editor (29 Nov 2026).

describe("Postings per job title", () => {
  it("counts whole-word matches the way the role matcher reads titles", () => {
    const titles = ["Senior Software Engineer", "Software Engineer II", "Solutions Engineer", "Sales Engineer, AI", "Pre-Sales Engineer", "Softwareengineer"];
    expect(titleCounts(titles, ["software engineer", "Sales Engineer", "pre sales engineer", "devrel engineer"])).toEqual({ "software engineer": 2, "sales engineer": 2, "pre sales engineer": 1, "devrel engineer": 0 });
  });

  it("keeps the busiest titles first, ties in their order", () => {
    expect(busiest(["a b", "c d", "e f", "g h"], { "a b": 1, "c d": 9, "e f": 0, "g h": 1 }, 3)).toEqual(["c d", "a b", "g h"]);
  });
});
