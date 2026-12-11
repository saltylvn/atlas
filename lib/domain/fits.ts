// The Career page's Good fits. Pure.
//
// You apply to every job yourself, on your MacBook, with Atlas Autofill in Safari. A 👍 on a good fit
// saves it to the jobs you want; you apply on the company's site and log it with "I applied".

import type { Application, JobMatch } from "./types";

/** The scorecard's split by who applied: Atlas (a form bot, on rows from before 23 Nov 2026) or you. */
export interface MethodSplit {
  atlas: { sent: number; answered: number };
  you: { sent: number; answered: number };
}

/** All time: applications sent and how many got any answer, by method. Saved jobs are not sent. */
export function byMethod(apps: readonly Pick<Application, "tier" | "status">[]): MethodSplit {
  const count = (tier: Application["tier"]) => {
    const sent = apps.filter((a) => a.tier === tier && a.status !== "saved");
    return { sent: sent.length, answered: sent.filter((a) => a.status !== "applied").length };
  };
  return { atlas: count("auto"), you: count("semi") };
}

/** The Career page anchor of the Good fits list. */
export const FITS_ID = "fits";

/** The Good fits list: every job you have not decided on, best fit first. */
export function openFits<T extends Pick<JobMatch, "rating" | "status" | "score">>(matches: readonly T[]): T[] {
  return matches.filter((m) => m.rating === 0 && m.status === "new").sort((a, b) => b.score - a.score);
}

/** What a list that is waiting on you says, so it reads as an alert: "13 jobs to take action on". */
export const actionLabel = (n: number): string => `${n} job${n === 1 ? "" : "s"} to take action on`;
