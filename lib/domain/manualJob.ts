// Jobs you add by hand from LinkedIn (owner's choice, 29 Nov 2026: paste only). Atlas never opens
// LinkedIn: you paste the job description (and, if you like, its link, kept only as a reference),
// and Atlas reads the pasted text with the same rules the Scout uses for every job it collects
// (observeTech). The job joins the market data (Market, Target Roles, Career Map, resume scores,
// Overall growth, the Career Mentor), labeled everywhere as added by hand from LinkedIn.
//
// Pure: pasted text in, one cleaned posting (or why not) out. No I/O.

import { parsePay, type RawJob } from "./careerAgent";
import { observeTech, type TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

/** The source name every hand-added LinkedIn job carries: how pages label and filter it. */
export const MANUAL_SOURCE = "LinkedIn (added by you)";
export const MAX_PASTE = 20_000;
/** How you can say the job is worked: LinkedIn shows one of these on every job. */
export const WORK_MODES = ["remote", "hybrid", "onsite"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export interface ManualJobInput {
  title: string;
  company: string;
  /** City and state, "Remote", or blank. */
  location: string;
  mode: WorkMode;
  /** Pay as LinkedIn shows it ("$110K/yr - $140K/yr"), or blank. */
  pay: string;
  description: string;
  /** The LinkedIn job link, kept as a reference only; never opened. */
  link: string;
}

/** A LinkedIn job link in its plain form (https://www.linkedin.com/jobs/view/123), or null. Nothing is fetched. */
export function linkedinLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
    const id = /\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/.exec(u.pathname)?.[1] ?? u.searchParams.get("currentJobId");
    return id && /^\d{6,}$/.test(id) ? `https://www.linkedin.com/jobs/view/${id}` : null;
  } catch {
    return null;
  }
}

/** Where to point a job that came with no usable link: LinkedIn's jobs page (never fetched). */
const NO_LINK = "https://www.linkedin.com/jobs/";

/** The pasted job as the Scout would have collected it. The work mode you chose is written into the location so the rules read it. */
export function manualRawJob(input: ManualJobInput): RawJob {
  const link = linkedinLink(input.link);
  const where = input.location.trim() || (input.mode === "remote" ? "United States" : "");
  // LinkedIn writes "$110K/yr - $140K/yr": the per-year marks are dropped so both ends of the range are read.
  const pay = parsePay(`${input.pay.replace(/\s*\/\s*(yr|year)\b/gi, "")} a year`);
  return {
    key: link ? `linkedin:${link.split("/").pop()}` : `linkedin:${input.company.trim().toLowerCase()}|${input.title.trim().toLowerCase()}`.slice(0, 200),
    source: MANUAL_SOURCE,
    title: input.title.trim().slice(0, 200),
    company: input.company.trim().slice(0, 160),
    url: link ?? NO_LINK,
    location: `${where}${where ? " " : ""}(${input.mode === "onsite" ? "On-site" : input.mode === "hybrid" ? "Hybrid" : "Remote"})`,
    text: `${input.description.slice(0, MAX_PASTE)}\nFull-time.`,
    postedAt: null,
    ...(pay && pay.unit === "year" ? { salaryMin: pay.min, salaryMax: pay.max } : {}),
  };
}

export type ManualRead = { ok: true; posting: TechPosting } | { ok: false; why: string };

/** Reads a pasted job with the Scout's rules: one cleaned posting, or why it does not count. */
export function readManualJob(input: ManualJobInput, today: LocalDate): ManualRead {
  if (input.description.trim().length < 200) return { ok: false, why: "Paste the whole job description: it is too short to read the skills and level from." };
  const { rows, quality } = observeTech([manualRawJob(input)], new Set(), today);
  const posting = rows[0];
  if (posting) return { ok: true, posting };
  if (quality.notTech) return { ok: false, why: "Atlas does not count this title as a tech job, so it would not join the market data. Check the title is the job's exact title." };
  if (quality.outsideUs) return { ok: false, why: "Atlas could not place this job in the U.S. Add its city and state, or choose Remote." };
  return { ok: false, why: "Atlas could not read this job. Check the title and description." };
}

/** True for a posting you added by hand from LinkedIn (it may also have been collected by the Scout). */
export const isManual = (p: Pick<TechPosting, "sources">): boolean => p.sources.includes(MANUAL_SOURCE);
/** True for a posting only you added: the ones the "hide hand-added" filter leaves out. */
export const onlyManual = (p: Pick<TechPosting, "sources">): boolean => p.sources.length > 0 && p.sources.every((s) => s === MANUAL_SOURCE);
