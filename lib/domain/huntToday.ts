// "Job hunt today" (30 Nov 2026): the one card on Today that says what to do for the job hunt:
// which jobs to apply to, which interviews are coming and whether prep is on the Plan, which
// applications are due a follow-up, and who you know at those companies. Everything is read
// from lists Atlas already builds (the Top 10, the tracker, your contacts); this only picks and
// arranges. Pure: data in, a plain object out. No I/O.

import { addDays, localDate } from "./dates";
import { followUpsDue } from "./careerPrep";
import { prepOnPlan, prepTask, shownRole } from "./planTasks";
import { referralsFor } from "./referrals";
import type { TopJob } from "./topTen";
import type { Application, Approval, Contact, LocalDate, TrackedInterview } from "./types";

/** How many jobs the card asks you to apply to. */
export const HUNT_APPLY = 3;
/** How many days ahead "this week" reaches, counting today. */
export const HUNT_DAYS = 7;

export interface HuntToday {
  apply: TopJob[];
  interviews: { interviewId: string; company: string; role: string; round: string; start: string; prepOnPlan: boolean }[];
  /** Due a follow-up with no draft yet (Add to Plan), or with a draft still waiting in the Apply Queue (draft: true). */
  followUps: { id: string; company: string; role: string; draft: boolean }[];
  referrals: { name: string; contactId: string; jobId: string; company: string; title: string }[];
  appliedToday: number;
  goal: number;
  empty: boolean;
}

export interface HuntInput {
  top: readonly TopJob[];
  interviews: readonly TrackedInterview[];
  applications: readonly Application[];
  approvals: readonly Approval[];
  contacts: readonly Contact[];
  tasks: readonly { title: string; status: string; day?: string | null }[];
  /** Interview ids already given a prep task (lib/agents/prepTasks.ts loadPrepped). */
  prepped?: readonly string[];
  /** Now, to leave out an interview that already ended today. Without it none is left out. */
  now?: Date;
  today: LocalDate;
  goal: number;
  /** The owner's time zone, for the day an interview falls on (as prepTask reads it). */
  timeZone?: string;
}

export function huntToday(input: HuntInput): HuntToday {
  const { today, timeZone, now } = input;
  const apply = input.top.slice(0, HUNT_APPLY);
  const last = addDays(today, HUNT_DAYS);
  const prepped = new Set(input.prepped ?? []);

  const interviews = input.interviews
    .filter((iv) => !/^cancel/i.test(iv.status))
    .filter((iv) => {
      // The same rule as the sync: one that already ended is behind you.
      const ends = Date.parse(iv.end || iv.start);
      return !now || !Number.isFinite(ends) || ends >= now.getTime();
    })
    .flatMap((iv) => {
      const task = prepTask(iv, today, timeZone);
      if (!task) return []; // a start that cannot be read, or a day already behind you
      const day = localDate(new Date(iv.start), timeZone ?? "America/Denver");
      if (day > last) return [];
      return [{ interviewId: iv.interviewId, company: iv.company, role: shownRole(iv.role), round: iv.round, start: iv.start, prepOnPlan: prepOnPlan(input.tasks, task, prepped, iv.interviewId) }];
    })
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  // Due with no draft yet, then those whose follow-up draft waits in the Apply Queue (the hourly sync drafts one for each due application).
  const waiting = new Set(input.approvals.filter((a) => a.kind === "follow-up" && a.status === "pending" && a.applicationId).map((a) => a.applicationId!));
  const followUps = [
    ...followUpsDue([...input.applications], [...input.approvals], today).map((a) => ({ id: a.id, company: a.company, role: a.role, draft: false })),
    ...input.applications.filter((a) => a.status === "applied" && waiting.has(a.id)).map((a) => ({ id: a.id, company: a.company, role: a.role, draft: true })),
  ];

  // One line per contact per job, in the order of the jobs; the jobs are the ones on the card.
  const groups = referralsFor(apply, input.contacts.filter((c) => c.name.trim() !== ""));
  const referrals = apply.flatMap((j) => groups.filter((g) => g.jobs.some((x) => x.id === j.id)).map((g) => ({ name: g.contact.name, contactId: g.contact.id, jobId: j.id, company: j.company, title: j.title })));

  const appliedToday = input.applications.filter((a) => a.appliedOn === today).length;
  return { apply, interviews, followUps, referrals, appliedToday, goal: input.goal, empty: apply.length === 0 && interviews.length === 0 && followUps.length === 0 };
}
