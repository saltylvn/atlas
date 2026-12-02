import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NORTH_STAR, northStarLine } from "@/lib/domain/northStar";

// The north star for growth and mentorship (owner's words, 29 Nov 2026).
describe("The north star", () => {
  it("is optimization and a well-paid early-career engineering job, said in one line", () => {
    expect(NORTH_STAR.salary).toBe(100_000);
    expect(northStarLine()).toMatch(/optimization.*well-paid job as an early-career engineer/);
  });

  it("leads the Career Mentor's goal and the Growth tab", () => {
    const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
    expect(read("lib/agents/mentor.ts")).toContain("`${northStarLine()} ${searchGoal(");
    expect(read("app/(app)/growth/page.tsx")).toContain("northStarLine()");
  });
});
