// Resume Optimization, part 1: a rules scorecard for each of your resumes (owner's request,
// 23 Nov 2026). Each resume is read from the PDF you uploaded, and measured against what that
// role's job postings ask for. The weights are Atlas's own; SCORE_PARTS explains each part. Pure: no AI, nothing written anywhere.
//
//   keywords   the 20 skills postings for the role name most often (last 60 days), each on
//              your resume or missing; a missing one you have elsewhere (your skills list or
//              another of your resumes) is an easy add, the rest are real gaps
//   headline   whether the resume names the role near the top
//   bullets    how many lines carry a number, and how many open weakly ("Responsible for")
//   length     a one-page resume reads about 350 to 800 words

import { canonicalRole } from "./targetRoles";
import { addDays } from "./dates";
import { LENS_LABEL, lensForRole, lensOf, type Lens } from "./roleLens";
import { extractSkills } from "./skills";
import type { TechPosting } from "./techMarket";
import type { LocalDate } from "./types";

export const KEYWORDS = 20;
export const SCORE_DAYS = 60;
export const WORDS = { min: 350, max: 800 };
/** The points each part can earn: 100 in all. Atlas's own weighting (23 Nov 2026), not a published standard. */
export const WEIGHTS = { keywords: 50, numbers: 20, openings: 10, headline: 10, length: 10 } as const;
/** The share of bullets with a number that earns full points for numbers. */
export const QUANT_TARGET = 0.6;

/** One part of the score, explained for the Resumes page. */
export interface ScorePart {
  key: keyof typeof WEIGHTS;
  label: string;
  points: number;
  /** Exactly what the code measures. */
  how: string;
  /** Why it is measured, and the guidance it follows (ids in SCORE_SOURCES). */
  why: string;
  sources: string[];
}

export interface ScoreSource {
  id: string;
  name: string;
  /** What it gives the score: data Atlas reads, or guidance the rule follows. */
  kind: "data" | "guidance";
  what: string;
  url?: string;
}

/** Where the score's inputs and rules come from. Data sources are read by Atlas; guidance is cited, not fetched. */
export const SCORE_SOURCES: readonly ScoreSource[] = [
  { id: "resume", name: "Your uploaded resume PDFs", kind: "data", what: "The text Atlas reads from each PDF uploaded on this page." },
  {
    id: "postings",
    name: "Job postings the Scout collects",
    kind: "data",
    what: `Every posting of the last ${SCORE_DAYS} days in the resume's role, from Remote OK, We Work Remotely, Jobicy, Himalayas, Remotive, Hacker News "Who is hiring", Adzuna and your watched companies' Greenhouse, Lever and Ashby boards. Collected every 2 hours by rules, no AI.`,
  },
  { id: "skills", name: "Atlas's skill list", kind: "data", what: "The skill names Atlas recognizes in text (lib/domain/skills.ts), used for both the postings and your resume, so both are read the same way." },
  { id: "growth", name: "Your skills on Growth and your other resumes", kind: "data", what: "Marks a missing keyword you already have elsewhere as an easy add rather than a gap." },
  {
    id: "jobscan",
    name: "Jobscan, how ATS match rates work",
    kind: "guidance",
    what: "Applicant tracking systems rank a resume by how many of the job's skills and keywords it names; Jobscan suggests aiming for a 65 to 75% match.",
    url: "https://www.jobscan.co/resume-scanner",
  },
  {
    id: "harvard",
    name: "Harvard Office of Career Services, resume guide",
    kind: "guidance",
    what: "Begin each line with an action verb, and quantify where possible.",
    url: "https://cdn-careerservices.fas.harvard.edu/wp-content/uploads/sites/161/2026/02/HES-Resume-samples-combined.pdf",
  },
  {
    id: "ladders",
    name: "Ladders eye-tracking study (2018)",
    kind: "guidance",
    what: "30 recruiters over 10 weeks spent about 7.4 seconds on a first scan, looking first at the current title near the top.",
    url: "https://www.theladders.com/career-advice/you-only-get-6-seconds-of-fame-make-it-count",
  },
];

/** The five parts, in the order they are weighted. Kept next to the formula so the page cannot drift from it. */
export const SCORE_PARTS: readonly ScorePart[] = [
  {
    key: "keywords",
    label: "Keywords",
    points: WEIGHTS.keywords,
    how: `Atlas counts the skills named in the role's postings and keeps the ${KEYWORDS} most asked. Each is weighted by its share of postings (a skill in 60% of postings counts three times one in 20%). Points = ${WEIGHTS.keywords} × the weighted share your resume names.`,
    why: "Tracking systems and recruiters search for the job's skills first.",
    sources: ["postings", "skills", "growth", "jobscan"],
  },
  {
    key: "numbers",
    label: "Numbers in bullets",
    points: WEIGHTS.numbers,
    how: `A bullet is a line of 7 or more words and 40 or more characters. Full points when ${Math.round(QUANT_TARGET * 100)}% of bullets carry a number, less in proportion below that.`,
    why: "Numbers show results, not duties.",
    sources: ["harvard"],
  },
  {
    key: "openings",
    label: "No weak openings",
    points: WEIGHTS.openings,
    how: `Points = ${WEIGHTS.openings} × the share of bullets that do not start with "Responsible for", "Worked on", "Helped", "Assisted", "Participated in", "Duties included", "Tasked with" or "Involved in".`,
    why: "An action verb says what you did; these openings say what you were near.",
    sources: ["harvard"],
  },
  {
    key: "headline",
    label: "Headline",
    points: WEIGHTS.headline,
    how: `${WEIGHTS.headline} points when the first 6 lines name the role (for example "Solutions" for Solutions Engineer), else 0. The Master Resume always gets them.`,
    why: "Recruiters read the title at the top first.",
    sources: ["ladders"],
  },
  {
    key: "length",
    label: "Length",
    points: WEIGHTS.length,
    how: `${WEIGHTS.length} points for ${WORDS.min} to ${WORDS.max} words (about one page), ${WEIGHTS.length / 2} otherwise.`,
    why: "A short first scan rewards a resume that fits on one page.",
    sources: ["ladders"],
  },
];
const WEAK = /^(responsible for|worked on|helped( to)?|assisted( with| in)?|participated in|duties included|tasked with|involved in)\b/i;

export interface ResumeText {
  /** The resume's name as its Notion row names it ("Software Engineer 1", "Master Resume"). */
  name: string;
  text: string;
}

export interface Keyword {
  skill: string;
  /** Share of the role's postings that name it. */
  share: number;
  onResume: boolean;
  /** Missing here, but on your skills list or another of your resumes: an easy add. */
  haveElsewhere: boolean;
}

export interface ResumeScorecard {
  name: string;
  /** The role it is measured against, or null for the Master Resume (all six roles together). */
  lens: Lens | null;
  against: string;
  postings: number;
  score: number;
  keywords: Keyword[];
  /** Postings' weight the resume covers: the sum of the shares of the keywords it names, over all 20. */
  coverage: number;
  headline: { ok: boolean; wanted: string };
  bullets: { lines: number; quantified: number; weak: string[] };
  words: number;
}

/** One resume's text from its indexed passages (titles "Resume: <name>"), in order. */
export function resumeTexts(rows: readonly { title: string; content: string }[]): ResumeText[] {
  const by = new Map<string, string[]>();
  for (const r of rows) {
    const name = r.title.replace(/^Resume:\s*/i, "").trim();
    if (!name) continue;
    by.set(name, [...(by.get(name) ?? []), r.content]);
  }
  return [...by].map(([name, parts]) => ({ name, text: parts.join("\n") }));
}

const lineList = (text: string) =>
  text
    .split(/\n+/)
    .map((l) => l.replace(/^[\s•●▪◦\-–—*]+/, "").trim())
    .filter(Boolean);

/** Bullet-like lines: sentences of a description, not headings or contact lines. */
const isBullet = (l: string) => l.length >= 40 && l.split(/\s+/).length >= 7;

export function scoreResume(resume: ResumeText, input: { postings: readonly TechPosting[]; today: LocalDate; mySkills: readonly string[]; otherResumes: readonly ResumeText[] }): ResumeScorecard {
  const lens = lensForRole(canonicalRole(resume.name));
  const since = addDays(input.today, -(SCORE_DAYS - 1));
  const pool = input.postings.filter((p) => p.lastSeen >= since && (lens ? lensOf(p.title) === lens : lensOf(p.title) !== null));

  const counts = new Map<string, number>();
  for (const p of pool) for (const s of new Set(p.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, KEYWORDS);

  const onMine = new Set(extractSkills(resume.text).map((s) => s.toLowerCase()));
  const elsewhere = new Set([...input.mySkills.map((s) => s.toLowerCase()), ...input.otherResumes.flatMap((r) => extractSkills(r.text).map((s) => s.toLowerCase()))]);
  const keywords: Keyword[] = top.map(([skill, n]) => {
    const on = onMine.has(skill.toLowerCase());
    return { skill, share: pool.length ? n / pool.length : 0, onResume: on, haveElsewhere: !on && elsewhere.has(skill.toLowerCase()) };
  });
  const totalWeight = keywords.reduce((s, k) => s + k.share, 0);
  const coverage = totalWeight ? keywords.filter((k) => k.onResume).reduce((s, k) => s + k.share, 0) / totalWeight : 0;

  const lines = lineList(resume.text);
  const bullets = lines.filter(isBullet);
  const wanted = lens ? LENS_LABEL[lens] : "your target role";
  const head = lines.slice(0, 6).join(" ").toLowerCase();
  const headline = { ok: lens ? head.includes(LENS_LABEL[lens].toLowerCase().replace(/ engineer$/, "")) : true, wanted };
  const quantified = bullets.filter((l) => /\d/.test(l)).length;
  const weak = bullets.filter((l) => WEAK.test(l)).slice(0, 5);
  const words = resume.text.split(/\s+/).filter(Boolean).length;

  // 100 points, by WEIGHTS (explained on the page from SCORE_PARTS).
  const quantShare = bullets.length ? quantified / bullets.length : 0;
  const score = Math.round(
    WEIGHTS.keywords * coverage +
      WEIGHTS.numbers * Math.min(1, quantShare / QUANT_TARGET) +
      WEIGHTS.openings * (bullets.length ? 1 - weak.length / bullets.length : 0) +
      (headline.ok ? WEIGHTS.headline : 0) +
      (words >= WORDS.min && words <= WORDS.max ? WEIGHTS.length : WEIGHTS.length / 2),
  );

  return { name: resume.name, lens, against: lens ? LENS_LABEL[lens] : "all six of your roles", postings: pool.length, score, keywords, coverage, headline, bullets: { lines: bullets.length, quantified, weak }, words };
}

/** Every resume's scorecard: your #1 role first, the Master Resume last. */
export function resumeScorecards(resumes: readonly ResumeText[], input: { postings: readonly TechPosting[]; today: LocalDate; mySkills: readonly string[]; roleOrder: readonly string[] }): ResumeScorecard[] {
  const cards = resumes.map((r) => scoreResume(r, { ...input, otherResumes: resumes.filter((o) => o !== r) }));
  const rank = (c: ResumeScorecard) => {
    if (!c.lens) return 1000;
    const i = input.roleOrder.findIndex((n) => lensForRole(canonicalRole(n)) === c.lens);
    return i < 0 ? 500 : i;
  };
  return cards.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** The words a length verdict uses. */
export const lengthNote = (words: number) => (words < WORDS.min ? `${words} words: room to add` : words > WORDS.max ? `${words} words: likely past one page` : `${words} words: one page`);
