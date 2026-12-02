import { describe, expect, it } from "vitest";
import type { RawJob } from "@/lib/domain/careerAgent";
import { levelFrom, mergeTech, observeTech } from "@/lib/domain/techMarket";
import { levelCut } from "@/lib/domain/west";
import { fromDescription, parseJobicy } from "@/lib/integrations/jobFeeds";

// Audit of 25 Nov 2026, PR 3: 42% of postings stated no level, and the remote feeds gave years
// of experience for 0 to 2% of theirs, because the requirement sits below the text that was read.

const DAY = "2026-11-25";
let n = 0;
const raw = (title: string, over: Partial<RawJob> = {}): RawJob => ({ key: `k${n++}`, source: "Acme careers", company: `Co ${n}`, url: `https://acme.com/jobs/${n}`, location: "Lehi, UT", text: "full time", postedAt: null, ...over, title });

describe("A level from the years a posting asks for", () => {
  it("uses the years only when the title states no level: 0 to 2 junior, 3 to 4 mid, 5 or more senior", () => {
    expect([0, 1, 2, 3, 4, 5, 8].map((y) => levelFrom("unstated", y))).toEqual(["junior", "junior", "junior", "mid", "mid", "senior", "senior"]);
    // A stated level wins, whatever the years; with neither, it stays unstated.
    expect(levelFrom("junior", 8)).toBe("junior");
    expect(levelFrom("staff+", 1)).toBe("staff+");
    expect(levelFrom("unstated", null)).toBe("unstated");
  });

  it("is recorded on the posting, from the description's own words", () => {
    const { rows, quality } = observeTech(
      [raw("Software Engineer", { text: "full time. 2+ years of experience with TypeScript." }), raw("Software Engineer", { text: "full time. 6+ years of experience building APIs." }), raw("Senior Software Engineer", { text: "full time. 1 year of experience." }), raw("Software Engineer")],
      new Set(),
      DAY,
    );
    expect(rows.map((r) => [r.seniority, r.yearsMin])).toEqual([
      ["junior", 2],
      ["senior", 6],
      ["senior", 1],
      ["unstated", null],
    ]);
    expect(quality.levelStated).toBe(3);
  });

  it("is kept when a later sync reads the title only", () => {
    const morning = observeTech([raw("Software Engineer", { company: "Zed", text: "full time. 3+ years of experience with Python." })], new Set(), DAY).rows[0]!;
    const later = observeTech([raw("Software Engineer", { company: "Zed" })], new Set(), DAY).rows[0]!;
    expect(later.seniority).toBe("unstated");
    expect(mergeTech(morning, later)).toMatchObject({ seniority: "mid", yearsMin: 3 });
  });

  it("puts a posting asking for 6 years out of the Western view, and keeps one asking for 2", () => {
    const [two, six] = observeTech([raw("Software Engineer", { text: "full time. 2+ years of experience." }), raw("Software Engineer", { text: "full time. 6+ years of experience." })], new Set(), DAY).rows;
    expect(levelCut(two!, 3, 100_000)).toBe("ok");
    // Left out for the years it asks, not the seniority read from them (final review I4b).
    expect(levelCut(six!, 3, 100_000)).toBe("years");
  });
});

describe("Requirements read from a feed's whole description", () => {
  const intro = `<p>${"We are a friendly company with a long story about ourselves. ".repeat(60)}</p>`;
  const requirements = "<h3>Requirements</h3><ul><li>4+ years of experience with Python and SQL</li><li>AWS Certified Developer is a plus</li></ul>";

  it("finds the years, skills and certifications that sit below the first 2,000 characters", () => {
    expect(intro.length).toBeGreaterThan(3000);
    expect(fromDescription("Data Engineer", intro + requirements)).toMatchObject({ yearsMin: 4, skills: expect.arrayContaining(["Python", "SQL"]), certs: ["AWS certification"] });
    // Nothing to read, nothing claimed.
    expect(fromDescription("Data Engineer", "")).toEqual({});
    expect(fromDescription("Engineer", "<p>Join us.</p>").yearsMin).toBeUndefined();
  });

  it("reaches the posting a feed parser returns, while its kept text stays short", () => {
    const [job] = parseJobicy({ jobs: [{ id: 1, url: "https://jobicy.com/jobs/1-data-engineer", jobTitle: "Data Engineer", companyName: "Acme", jobType: ["Full-Time"], jobGeo: "USA", jobDescription: intro + requirements }] });
    expect(job).toMatchObject({ yearsMin: 4 });
    expect(job!.text.length).toBeLessThanOrEqual(300);
    // And from there, the level: 4 years with no level in the title is mid.
    expect(observeTech([job!], new Set(["Jobicy"]), DAY).rows[0]).toMatchObject({ seniority: "mid", yearsMin: 4 });
  });
});
