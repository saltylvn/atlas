import "server-only";
import { randomUUID } from "node:crypto";
import type { Context } from "@/lib/context";
import type { Store } from "@/lib/data/store";
import type { AgentMissing } from "@/lib/domain/chiefOfStaff";
import type { AgentRunEvent } from "@/lib/domain/types";
import { strategistDue } from "@/lib/domain/weeklyPlan";
import { isPaused, logRun, NO_MODEL } from "./log";
import { tracer } from "./trace";
import { runWeeklyStrategist } from "./weeklyStrategist";

// The night shift: Sunday night, once, the Planner proposes next week's plan, waiting for your
// approval in the morning. A workflow, not an agent: the schedule and the check are code; the
// Planner does the judging. Display-only: it writes the proposed plan inside Atlas and sends
// nothing.

export const NIGHT_TASK = "Night shift: plan next week";
/** The hours on your clock when it may run. */
export const NIGHT_HOURS: readonly number[] = [22, 23];
/** One agent run needs about this long; a run is not started with less left. */
const RUN_MS = 100_000;

export interface NightResult {
  /** Sunday night: the Weekly Strategist proposed next week's plan. */
  planned: boolean;
  /** Why it stopped, in plain words. */
  stopped: string;
}

export async function runNightShift(ctx: Context, opts: { trigger: AgentRunEvent["trigger"]; persist: Store; honorPause: boolean }): Promise<NightResult | AgentMissing> {
  const runId = randomUUID();
  const { persist, trigger } = opts;
  // The Applications bot's Pause stops the agents it runs, at night too.
  if (opts.honorPause && (await isPaused(ctx, "career"))) {
    await logRun(ctx, { runId, agent: "career", task: NIGHT_TASK, status: "skipped", trigger, detail: "Paused in Mission Control", ...NO_MODEL });
    return { missing: "skipped", why: "paused in Mission Control" };
  }
  await logRun(ctx, { runId, agent: "career", task: NIGHT_TASK, status: "started", trigger, detail: "", ...NO_MODEL });
  const t = tracer();
  const end = ctx.deadline ?? Date.now() + 240_000;
  const out: NightResult = { planned: false, stopped: "" };
  try {
    if (!strategistDue(ctx.settings.weeklyPlan, ctx.today)) out.stopped = "no plan is due tonight";
    else if (end - Date.now() < RUN_MS + 20_000) out.stopped = "out of time this run; the next run tonight carries on";
    else {
      const plan = await t.step("Plan next week (Planner)", () => runWeeklyStrategist(ctx, { persist, trigger: "schedule", deadline: Math.min(Date.now() + RUN_MS, end - 20_000) }), (r) => `${r.plan.moves.length} moves by ${r.writer}, waiting for your approval`);
      out.planned = !plan.kept;
    }
    if (!out.stopped) out.stopped = "done";
    await logRun(ctx, { runId, agent: "career", task: NIGHT_TASK, status: "succeeded", trigger, detail: `${out.planned ? "next week planned" : "nothing planned"}: ${out.stopped}`, ...NO_MODEL, ...t.finish() });
    return out;
  } catch (err) {
    const why = (err as Error).message?.slice(0, 300) || "unknown error";
    await logRun(ctx, { runId, agent: "career", task: NIGHT_TASK, status: "failed", trigger, detail: why, ...NO_MODEL, ...t.finish() });
    return { missing: "failed", why };
  }
}
