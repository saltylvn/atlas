import { describe, expect, it } from "vitest";
import { checkNotes, notesFacts, notesFromAnswer, notesRunId, topTenObservations } from "@/lib/domain/topTenNotes";
import type { TopJob } from "@/lib/domain/topTen";

// The Mentor on the Top 10 (30 Nov 2026): a note per job only when it adds something, and two
// observations, when your rules cost you jobs and when the ten lean on one employer or role.

const job = (id: string, company: string, role = "Software Engineer"): TopJob =>
  ({ id, source: "fit", title: "Software Engineer", company, url: "https://x.example", place: "Salt Lake City, UT", pay: "$100k-$120k", level: null, years: 2, postedAt: null, from: "Test", kitId: null, matchId: id, fingerprint: null, role, score: 60, why: ["entry level", "posted 1 day ago"], market: ["Software Engineer: 12 openings you could work in 30 days, median pay $105k (your target $100k)."], fit: { hidden: false, reasons: [], adjust: 0, tags: [] } }) as TopJob;
const jobs = [job("a", "Pluralsight"), job("b", "Cricut")];

describe("The Mentor's notes on the Top 10", () => {
  it("gives the model each job's facts with its id", () => {
    expect(notesFacts(jobs)[0]).toMatch(/^\[a\] Software Engineer at Pluralsight/);
  });

  it("keeps a note that adds something, and drops each kind of bad one", () => {
    const { kept, dropped } = checkNotes(
      [
        { id: "a", text: "Lead with your Atlas MCP server: Pluralsight's team ships integrations." },
        { id: "zz", text: "A job that was never offered to you at all." },
        { id: "b", text: "Pluralsight is hiring fast, stress your agents work." },
        { id: "a", text: "Stress the 7 integrations you shipped for clients." },
        { id: "b", text: "Entry level, posted 1 day ago, median pay." },
        { id: "b", text: "See https://cricut.example for the team page first." },
      ],
      jobs,
    );
    expect(kept).toEqual([{ id: "a", text: "Lead with your Atlas MCP server: Pluralsight's team ships integrations." }]);
    expect(dropped.map((d) => d.why)).toEqual(["not one of the ten", "names another job's company", "a number not in the facts", "only restates the rules", "a link"]);
  });
});

describe("The day's notes, read back", () => {
  it("are kept by job id, and a broken save reads as none", () => {
    expect(notesFromAnswer(JSON.stringify([{ id: "a", text: "Lead with your MCP server work." }]))).toEqual({ a: "Lead with your MCP server work." });
    expect(notesFromAnswer("not json")).toEqual({});
    expect(notesFromAnswer(undefined)).toEqual({});
    expect(notesRunId("2026-11-30")).toBe("topten-notes:2026-11-30");
  });
});

describe("The Mentor's observations on the Top 10", () => {
  it("says when your rules hide 30% or more of the week's jobs, with the top rule", () => {
    const o = topTenObservations({ jobs, pool: 7, hidden: 3, hiddenBy: { "CRM: Salesforce (Never)": 2, "Cloud: Azure (Never)": 1 } });
    const hiding = o.find((x) => x.id === "rules:hiding");
    expect(hiding?.fact).toBe("Your fit rules hid 3 of 10 jobs this week (30%), most often CRM: Salesforce (Never).");
    expect(topTenObservations({ jobs, pool: 8, hidden: 2, hiddenBy: {} }).some((x) => x.id === "rules:hiding")).toBe(false);
  });

  it("says when five or more of the ten share one employer or role", () => {
    const same = Array.from({ length: 5 }, (_, i) => job(`j${i}`, "Pluralsight"));
    expect(topTenObservations({ jobs: same, pool: 5, hidden: 0, hiddenBy: {} }).find((x) => x.id === "top:concentrated")?.fact).toBe("5 of your Top 10 are at Pluralsight.");
    expect(topTenObservations({ jobs, pool: 2, hidden: 0, hiddenBy: {} }).some((x) => x.id === "top:concentrated")).toBe(false);
  });
});
