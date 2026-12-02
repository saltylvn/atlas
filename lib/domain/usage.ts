// Usage: what Atlas's AI costs, and how close it runs to its limits (owner's request, 25 Nov 2026).
//
// Two records already hold everything:
//   ai_usage     one row per model call that passed the gate (lib/ai/budget.ts): what the daily
//                limit counts
//   agent_runs   one row per finished run, with the model that answered, its tokens and an
//                estimated cost (lib/ai/models.ts prices)
// The cost is an estimate at the provider's paid prices. On Gemini's free tier the bill is $0;
// the estimate says what the same use would cost on a paid plan.
//
// Not doing: Vercel, Supabase or Firecrawl usage (each needs its own account API), and nothing
// here stops a call. The daily limit in lib/ai/budget.ts does that.
//
// Pure: rows in, a summary out. No I/O.

import { addDays, localDate } from "./dates";
import type { AgentRunEvent, LocalDate } from "./types";

export interface UsageInput {
  today: LocalDate;
  timeZone: string;
  /** Finished and started runs from the last 30 days. */
  runs: readonly Pick<AgentRunEvent, "agent" | "status" | "model" | "inputTokens" | "outputTokens" | "costUsd" | "detail" | "at">[];
  /** When each AI call of the last 30 days was made (ISO instants). */
  calls: readonly string[];
  /** AI calls so far on the gate's day (UTC), and the daily limit. */
  callsToday: number;
  dailyLimit: number;
  /** Your monthly budget for AI, in U.S. dollars. 0 means none (the free tier). */
  monthlyBudgetUsd: number;
}

export interface UsageRow {
  name: string;
  runs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface UsageWindow {
  days: number;
  calls: number;
  /** Finished runs, and how many of them a model answered. */
  runs: number;
  byModel: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface UsageSummary {
  today: { calls: number; limit: number; share: number };
  week: UsageWindow;
  month: UsageWindow;
  /** AI calls a day, oldest first, the last 14 days. */
  perDay: { day: LocalDate; calls: number }[];
  /** The last 30 days, most expensive first. */
  agents: UsageRow[];
  models: UsageRow[];
  budget: { monthlyUsd: number; spentUsd: number; share: number | null; status: "free" | "ok" | "near" | "over" };
}

/** A finished run's row: the one that carries the model, tokens and cost. */
const finished = (r: Pick<AgentRunEvent, "status">) => r.status === "succeeded" || r.status === "failed";

/** Rounded to the cent, so sums of small estimates read cleanly. */
const cents = (n: number) => Math.round(n * 100) / 100;

function window(input: UsageInput, days: number): UsageWindow {
  const from = addDays(input.today, -(days - 1));
  const inWindow = (iso: string) => localDate(new Date(iso), input.timeZone) >= from;
  const runs = input.runs.filter((r) => finished(r) && inWindow(r.at));
  return {
    days,
    calls: input.calls.filter(inWindow).length,
    runs: runs.length,
    byModel: runs.filter((r) => r.model).length,
    inputTokens: runs.reduce((n, r) => n + r.inputTokens, 0),
    outputTokens: runs.reduce((n, r) => n + r.outputTokens, 0),
    costUsd: cents(runs.reduce((n, r) => n + r.costUsd, 0)),
  };
}

function rows(runs: UsageInput["runs"], key: (r: UsageInput["runs"][number]) => string): UsageRow[] {
  const by = new Map<string, UsageRow>();
  for (const r of runs) {
    const name = key(r);
    if (!name) continue;
    const row = by.get(name) ?? { name, runs: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
    row.runs++;
    row.inputTokens += r.inputTokens;
    row.outputTokens += r.outputTokens;
    row.costUsd += r.costUsd;
    by.set(name, row);
  }
  return [...by.values()]
    .map((r) => ({ ...r, costUsd: cents(r.costUsd) }))
    .sort((a, b) => b.costUsd - a.costUsd || b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens) || a.name.localeCompare(b.name));
}

/** At this share of the monthly budget, Usage says you are near it. */
export const BUDGET_NEAR = 0.8;

export function usageSummary(input: UsageInput): UsageSummary {
  const month = window(input, 30);
  const from14 = addDays(input.today, -13);
  const counts = new Map<string, number>();
  for (const iso of input.calls) {
    const d = localDate(new Date(iso), input.timeZone);
    if (d >= from14) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const perDay = Array.from({ length: 14 }, (_, i) => {
    const day = addDays(from14, i);
    return { day, calls: counts.get(day) ?? 0 };
  });
  // The calendar month so far, for the budget: the same days a bill would cover.
  const monthStart = `${input.today.slice(0, 8)}01`;
  const spentUsd = cents(input.runs.filter((r) => finished(r) && localDate(new Date(r.at), input.timeZone) >= monthStart).reduce((n, r) => n + r.costUsd, 0));
  const budget = input.monthlyBudgetUsd;
  const share = budget > 0 ? spentUsd / budget : null;
  const recent = input.runs.filter(finished);
  return {
    today: { calls: input.callsToday, limit: input.dailyLimit, share: input.dailyLimit > 0 ? Math.min(1, input.callsToday / input.dailyLimit) : 0 },
    week: window(input, 7),
    month,
    perDay,
    agents: rows(recent.filter((r) => r.model), (r) => r.agent),
    models: rows(recent, (r) => r.model),
    budget: { monthlyUsd: budget, spentUsd, share, status: budget <= 0 ? "free" : share! >= 1 ? "over" : share! >= BUDGET_NEAR ? "near" : "ok" },
  };
}
