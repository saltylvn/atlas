import { describe, expect, it } from "vitest";
import { daysCollected, roleWindows } from "@/lib/domain/roleWindows";
import type { TargetRole } from "@/lib/domain/targetRoles";

// New postings per role this week, this month and in the last 6 months (29 Nov 2026).

const roles: TargetRole[] = [
  { name: "Solutions Engineer", titles: ["solutions engineer"] },
  { name: "Software Engineer", titles: ["software engineer"] },
];
const t = (title: string, n: number) => ({ title, n, firstSeen: "2026-11-13" });

describe("New postings per role, by window", () => {
  it("counts each window, and states the pace once there are two weeks of data", () => {
    const rows = roleWindows(
      { week: [t("Solutions Engineer", 10), t("Software Engineer", 40)], month: [t("Solutions Engineer", 20), t("Software Engineer", 100)], half: [t("Solutions Engineer", 20), t("Software Engineer", 100)] },
      roles,
      "2026-11-29",
      "2026-11-13",
    );
    // 17 days of data: about 2.4 weeks, so an average week is 8 Solutions and 41 Software postings.
    expect(rows[0]).toEqual({ role: "Solutions Engineer", week: 10, month: 20, half: 20, pace: "This week's 10 new postings are 21% above an average week (8)." });
    expect(rows[1]!.pace).toBe("This week's 40 new postings are about an average week (41).");
  });

  it("says nothing about pace with under two weeks of data", () => {
    const rows = roleWindows({ week: [t("Solutions Engineer", 3)], month: [t("Solutions Engineer", 3)], half: [t("Solutions Engineer", 3)] }, roles, "2026-11-29", "2026-11-25");
    expect(rows[0]!.pace).toBeNull();
    expect(rows[1]).toEqual({ role: "Software Engineer", week: 0, month: 0, half: 0, pace: null });
    expect([daysCollected("2026-11-29", "2026-11-13"), daysCollected("2026-11-29", null)]).toEqual([17, 0]);
  });
});
