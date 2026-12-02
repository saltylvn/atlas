import type { Store } from "@/lib/data/store";
import { startState } from "@/lib/domain/agentState";
import { PREP_TASKS_RUN, prepOnPlan, prepTask, preppedFrom, withPrepped } from "@/lib/domain/planTasks";
import type { LocalDate, TrackedInterview } from "@/lib/domain/types";

// A prep task on the Plan before each interview (30 Nov 2026), made by the hourly sync. Workflow, not
// agent: code only. Keyed on the interview's id (final fix wave): the ids already given a prep task
// are kept in the run-state store, so a task the owner deleted, renamed or finished never comes
// back, and a second interview with the same title gets its own. It only acts on interviews linked
// to one of your applications (a calendar event that merely says "interview" stays a tap on Today),
// and skips cancelled, ended and past interviews. Nothing leaves Atlas.

type RunStore = Pick<Store, "agentRunState">;

/** The interview ids already given a prep task, oldest first. A failed read throws: guessing could duplicate tasks. */
export async function loadPrepped(store: RunStore): Promise<string[]> {
  return preppedFrom((await store.agentRunState.get(PREP_TASKS_RUN))?.state.answer);
}

/** Adds interview ids to the record, keeping the newest 200. */
export async function markPrepped(store: RunStore, ids: readonly string[], known?: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const kept = withPrepped(known ?? (await loadPrepped(store)), ids);
  const state = startState(PREP_TASKS_RUN, "Interviews already given a prep task on the Plan", [], { steps: 0, calls: 0 }, new Date().toISOString());
  await store.agentRunState.save(PREP_TASKS_RUN, PREP_TASKS_RUN, "done", { ...state, answer: JSON.stringify(kept) });
}

/** Creates each missing prep task, one at a time; returns how many it made. */
export async function ensurePrepTasks(store: Pick<Store, "tasks" | "agentRunState">, interviews: readonly TrackedInterview[], today: LocalDate, timeZone?: string, now: Date = new Date()): Promise<number> {
  const [tasks, known] = await Promise.all([store.tasks.list(), loadPrepped(store)]);
  const prepped = new Set(known);
  const planned = [...tasks];
  const recorded: string[] = [];
  let made = 0;
  for (const iv of interviews) {
    if (!iv.applicationId || prepped.has(iv.interviewId) || /^cancel/i.test(iv.status)) continue;
    const ends = Date.parse(iv.end || iv.start);
    if (Number.isFinite(ends) && ends < now.getTime()) continue;
    const task = prepTask(iv, today, timeZone);
    if (!task) continue;
    // A task already planned for it (made before this record existed, or by the tap) is recorded, not repeated.
    if (!prepOnPlan(planned, task, prepped, iv.interviewId)) {
      planned.push(await store.tasks.create(task));
      made++;
    }
    prepped.add(iv.interviewId);
    recorded.push(iv.interviewId);
  }
  await markPrepped(store, recorded, known);
  return made;
}
