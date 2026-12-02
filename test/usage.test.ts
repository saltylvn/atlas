import { describe, expect, it } from "vitest";
import { BUDGET_NEAR, usageSummary, type UsageInput } from "@/lib/domain/usage";

const TZ = "America/Denver";
const run = (over: Partial<UsageInput["runs"][number]> = {}): UsageInput["runs"][number] => ({ agent: "mentor", status: "succeeded", model: "gemini-3.5-flash-lite", inputTokens: 1000, outputTokens: 200, costUsd: 0.001, detail: "", at: "2026-11-25T18:00:00Z", ...over });
const base = (over: Partial<UsageInput> = {}): UsageInput => ({ today: "2026-11-25", timeZone: TZ, runs: [], calls: [], callsToday: 0, dailyLimit: 60, monthlyBudgetUsd: 0, ...over });

describe("Usage: what Atlas's AI costs", () => {
  it("counts today's calls against the daily limit", () => {
    expect(usageSummary(base({ callsToday: 15 })).today).toEqual({ calls: 15, limit: 60, share: 0.25 });
    expect(usageSummary(base({ callsToday: 90 })).today.share).toBe(1);
    expect(usageSummary(base({ dailyLimit: 0 })).today.share).toBe(0);
  });

  it("sums the last 7 and 30 days from finished runs, on your own calendar days", () => {
    const s = usageSummary(
      base({
        runs: [
          run(),
          run({ model: "", inputTokens: 0, outputTokens: 0, costUsd: 0 }),
          run({ status: "started" }),
          run({ at: "2026-11-15T18:00:00Z", costUsd: 0.5 }),
          // 01:00 UTC on the 26th is still the 25th in Denver.
          run({ at: "2026-11-26T01:00:00Z" }),
          run({ at: "2026-10-01T18:00:00Z", costUsd: 9 }),
        ],
        calls: ["2026-11-25T18:00:00Z", "2026-11-20T18:00:00Z", "2026-11-10T18:00:00Z", "2026-10-01T18:00:00Z"],
      }),
    );
    expect(s.week).toMatchObject({ days: 7, calls: 2, runs: 3, byModel: 2, inputTokens: 2000, outputTokens: 400, costUsd: 0 });
    expect(s.month).toMatchObject({ days: 30, calls: 3, runs: 4, byModel: 3, costUsd: 0.5 });
  });

  it("lists the last 14 days of calls, oldest first, with empty days kept", () => {
    const s = usageSummary(base({ calls: ["2026-11-25T18:00:00Z", "2026-11-25T19:00:00Z", "2026-11-12T18:00:00Z", "2026-11-11T18:00:00Z"] }));
    expect(s.perDay).toHaveLength(14);
    expect(s.perDay[0]).toEqual({ day: "2026-11-12", calls: 1 });
    expect(s.perDay.at(-1)).toEqual({ day: "2026-11-25", calls: 2 });
    expect(s.perDay.reduce((n, d) => n + d.calls, 0)).toBe(3);
  });

  it("ranks agents and models by estimated cost; a run with no model is not an agent's AI use", () => {
    const s = usageSummary(base({ runs: [run({ agent: "analyst", costUsd: 0.2 }), run({ agent: "mentor", costUsd: 0.05 }), run({ agent: "mentor", costUsd: 0.05 }), run({ agent: "scout", model: "", costUsd: 0 }), run({ agent: "analyst", model: "gemini-3.8-flash", costUsd: 0.4 })] }));
    expect(s.agents.map((a) => [a.name, a.runs, a.costUsd])).toEqual([
      ["analyst", 2, 0.6],
      ["mentor", 2, 0.1],
    ]);
    expect(s.models.map((m) => m.name)).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("measures the month so far against a budget, and says free when there is none", () => {
    const runs = [run({ costUsd: 4 }), run({ at: "2026-11-02T18:00:00Z", costUsd: 4.5 }), run({ at: "2026-10-30T18:00:00Z", costUsd: 50 })];
    expect(usageSummary(base({ runs })).budget).toEqual({ monthlyUsd: 0, spentUsd: 8.5, share: null, status: "free" });
    expect(usageSummary(base({ runs, monthlyBudgetUsd: 20 })).budget.status).toBe("ok");
    expect(usageSummary(base({ runs, monthlyBudgetUsd: 8.5 / BUDGET_NEAR - 0.01 })).budget.status).toBe("near");
    expect(usageSummary(base({ runs, monthlyBudgetUsd: 8 })).budget).toMatchObject({ status: "over", share: 8.5 / 8 });
  });
});
