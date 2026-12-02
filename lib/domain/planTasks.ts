// Plan tasks made from career work (30 Nov 2026): a Mentor insight, a quiet application, an
// upcoming interview. Each is built with planTask, so the title, area and priority match every other
// "Add to Plan" in Atlas. A task on the Plan is the most any of this does: nothing is sent.
// A prep task is keyed on its interview's id (final fix wave): the ids already given one are kept
// in a small record, so a task the owner deletes or renames never comes back, and a second
// interview with the same title still gets its own.
//
// Pure: data in, a task out. No I/O.

import { z } from "zod";
import { ROLE_NOT_LISTED } from "./applications";
import { addDays, localDate, shortDate } from "./dates";
import type { MentorInsight } from "./mentor";
import { planTask } from "./positioningMemo";
import type { Application, LocalDate, TrackedInterview } from "./types";

/** Where "today" is when no time zone is given: the owner's. */
const OWNER_ZONE = "America/Denver";

/** The Mentor's "do today" as a Plan task. */
export const insightTask = (i: Pick<MentorInsight, "action" | "title">, today: LocalDate) => planTask(i.action, `From the Mentor: ${i.title}`, today);

/** A quick nudge to write to a company that has gone quiet. */
export const followUpTask = (a: Pick<Application, "company" | "role"> & { nextAction?: string | null }, today: LocalDate) => {
  const next = a.nextAction?.trim();
  return planTask(`Follow up with ${a.company} about ${a.role}`, next ? `Next step due: ${next}. From your Tracker.` : "No reply in a week. From Apply.", today, 15);
};

/**
 * Prepare for an interview: planned the day before it, or today when that day has passed.
 * null when the interview's day (in your time zone) is already behind you.
 */
export function prepTask(iv: Pick<TrackedInterview, "company" | "role" | "round" | "start">, today: LocalDate, timeZone: string = OWNER_ZONE) {
  const at = new Date(iv.start);
  if (!Number.isFinite(at.getTime())) return null;
  const day = localDate(at, timeZone);
  if (day < today) return null;
  const before = addDays(day, -1);
  return planTask(prepTitle(iv), `Interview on ${shortDate(day)}. From your Tracker.`, before < today ? today : before);
}

/** "Prepare for Interview 1 at Acme (Engineer)", without the brackets when the role is blank or not listed. */
export function prepTitle(iv: Pick<TrackedInterview, "company" | "role" | "round">): string {
  const role = shownRole(iv.role);
  return `Prepare for ${iv.round} at ${iv.company}${role ? ` (${role})` : ""}`;
}

/** The role as the owner should read it: "" when it is blank or "Role not listed". */
export const shownRole = (role: string): string => (role.trim() === ROLE_NOT_LISTED ? "" : role.trim());

/** Where the record of interviews given a prep task is kept (the agent run-state store). */
export const PREP_TASKS_RUN = "prep-tasks";
/** How many interview ids the record keeps: the newest. */
export const PREPPED_KEEP = 200;

const PreppedId = z.string().min(1).max(300);
const okId = (x: unknown): x is string => PreppedId.safeParse(x).success;

/** The interview ids in a saved record; a bad entry is dropped on its own; none when the record is missing or unreadable. */
export function preppedFrom(answer: string | undefined): string[] {
  if (!answer) return [];
  try {
    const raw: unknown = JSON.parse(answer);
    return Array.isArray(raw) ? raw.filter(okId) : [];
  } catch {
    return [];
  }
}

/** The record with these ids added last, each once, keeping the newest PREPPED_KEEP. An id over 300 characters is skipped. */
export function withPrepped(ids: readonly string[], add: readonly string[]): string[] {
  const fresh = new Set(add.filter(okId));
  return [...ids.filter((x) => okId(x) && !fresh.has(x)), ...fresh].slice(-PREPPED_KEEP);
}

/**
 * Prep for this interview is on the Plan: its id is in the record, or a task with the prep
 * title is planned for the same day, or for no day, in any status (done counts: a finished task must
 * not come back). A task with that title on another day is another interview's.
 */
export function prepOnPlan(tasks: readonly { title: string; status: string; day?: string | null }[], task: { title: string; day: string }, prepped: ReadonlySet<string>, interviewId: string): boolean {
  return prepped.has(interviewId) || tasks.some((t) => t.title === task.title && (t.day == null || t.day === task.day));
}
