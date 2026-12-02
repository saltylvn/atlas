// The Mentor on the Top 10 (owner's request, 30 Nov 2026): it speaks only where it adds value.
//
//   notes          in its morning run, in the same model call, one line per Top 10 job: what to stress
//                  from your own material, or a risk the rules can't see. Checked here; a note that
//                  fails is dropped for that job only, and the job shows its rules reasons alone.
//   observations   when your fit rules hide 30% or more of the week's jobs (is a rule costing you
//                  openings?), and when five or more of the ten share one employer or role.
//
// The Mentor reads the facts; it never adds a job, changes a rank or edits a rule. Pure; no I/O.

import { z } from "zod";
import type { Observation } from "./mentor";
import type { TopJob } from "./topTen";

export const JobNotesOut = z.array(z.object({ id: z.string().min(1).max(200), text: z.string().min(10).max(220) })).max(10);
export type JobNote = z.infer<typeof JobNotesOut>[number];

/** Each job's facts for the model, with its id in brackets. */
export function notesFacts(jobs: readonly TopJob[]): string[] {
  return jobs.map((j) => `[${j.id}] ${j.title} at ${j.company}${j.place ? `, ${j.place}` : ""}${j.pay ? `, ${j.pay}` : ""}. Why: ${j.why.join("; ") || "none"}. Market: ${j.market.join(" ") || "none"}`);
}

const nums = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? [];
const words = (s: string) => (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !COMMON.has(w));
const COMMON = new Set(["this", "that", "with", "your", "their", "they", "from", "have", "will", "role", "about", "into", "more", "than", "very", "also", "just", "here", "there"]);

/** The notes that may be shown, and why each other one was dropped. */
export function checkNotes(notes: readonly JobNote[], jobs: readonly TopJob[]): { kept: JobNote[]; dropped: { id: string; why: string }[] } {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const known = new Set(notesFacts(jobs).flatMap(nums));
  const kept: JobNote[] = [];
  const dropped: { id: string; why: string }[] = [];
  const seen = new Set<string>();
  for (const n of notes) {
    const j = byId.get(n.id);
    const text = n.text.toLowerCase();
    const why = !j
      ? "not one of the ten"
      : /https?:\/\/|www\./.test(text)
        ? "a link"
        : jobs.some((o) => o.id !== j.id && o.company && text.includes(o.company.toLowerCase())) && !text.includes(j.company.toLowerCase())
          ? "names another job's company"
          : nums(n.text).some((x) => !known.has(x))
            ? "a number not in the facts"
            : words(n.text).every((w) => words([j.title, j.company, j.place ?? "", j.pay ?? "", ...j.why, ...j.market].join(" ")).includes(w))
              ? "only restates the rules"
              : seen.has(n.id)
                ? "a second note for the same job"
                : null;
    if (why) dropped.push({ id: n.id, why });
    else {
      seen.add(n.id);
      kept.push(n);
    }
  }
  return { kept, dropped };
}

/** Rules hiding at least this share of the week's jobs is worth a word. */
export const HIDING_SHARE = 0.3;
/** This many of the ten at one employer or in one role is worth a word. */
export const CONCENTRATED = 5;

export function topTenObservations(t: { jobs: readonly TopJob[]; pool: number; hidden: number; hiddenBy: Record<string, number> }): Observation[] {
  const out: Observation[] = [];
  const total = t.pool + t.hidden;
  if (total > 0 && t.hidden / total >= HIDING_SHARE) {
    const share = Math.round((t.hidden / total) * 100);
    const top = Object.entries(t.hiddenBy).sort((a, b) => b[1] - a[1])[0]?.[0];
    out.push({
      id: "rules:hiding",
      area: "targeting",
      severity: 40 + Math.min(30, share - 30),
      fact: `Your fit rules hid ${t.hidden} of ${total} jobs this week (${share}%)${top ? `, most often ${top}` : ""}.`,
      action: "Check on Apply whether that rule is worth the openings it costs you.",
      metric: `${share}%`,
    });
  }
  const most = (key: (j: TopJob) => string | null) => {
    const counts = new Map<string, number>();
    for (const j of t.jobs) {
      const k = key(j);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1])[0];
  };
  const employer = most((j) => j.company || null);
  const role = most((j) => j.role);
  if (employer && employer[1] >= CONCENTRATED)
    out.push({ id: "top:concentrated", area: "targeting", severity: 45, fact: `${employer[1]} of your Top 10 are at ${employer[0]}.`, action: `Apply to the best one or two at ${employer[0]}, then spread the rest across other employers.`, metric: `${employer[0]}:${employer[1]}` });
  else if (role && role[1] >= CONCENTRATED && role[1] < t.jobs.length)
    out.push({ id: "top:concentrated", area: "targeting", severity: 35, fact: `${role[1]} of your Top 10 are ${role[0]} roles.`, action: "Keep one or two slots for your next target role so you learn which one answers.", metric: `${role[0]}:${role[1]}` });
  return out;
}

/** Where a day's notes are kept: the Mentor's run state (the Mentor never writes settings). */
export const notesRunId = (day: string) => `topten-notes:${day}`;

/** The notes saved in a run state's answer, or none when it is missing or malformed. */
export function notesFromAnswer(answer: string | undefined): Record<string, string> {
  if (!answer) return {};
  try {
    const p = JobNotesOut.safeParse(JSON.parse(answer));
    return p.success ? Object.fromEntries(p.data.map((n) => [n.id, n.text])) : {};
  } catch {
    return {};
  }
}
