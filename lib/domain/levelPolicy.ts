// The level a posting is judged against, in one place. It follows the career stage you target
// (entry, early, mid or senior, set on the Your targets strip on Apply and Market, or on Resumes;
// unset reads as early) and the most years you allow (Settings; default 3, from your own funnel:
// most rejections were a screen saying no within days, on level and keywords). `levelFit` is the
// one rule: title, stated years, a seniority field and, when nothing else says, pay.
//
// Every agent reads this file, so they cannot disagree:
//   Scout / Applications  which postings become matches (lib/domain/careerAgent.ts `candidates`)
//   Apply Queue           which queued jobs are flagged and kept out of the Top 10
//   Career Mentor         the goal its model is given, and an observation when the queue breaks the rule
//   Pitch                 says so before tailoring a job above the level
//   Claude (MCP)          the rule and each queued job's verdict
// Pure: text in, a verdict out.

import { isSenior, titleLevel, tooSeniorTitle } from "./careerAgent";
import { paysAboveLevel } from "./payRule";
import { yearsAsked } from "./requirements";
import type { Settings } from "./types";

export const CAREER_STAGES = ["entry", "early", "mid", "senior"] as const;
export type CareerStage = (typeof CAREER_STAGES)[number];
export const STAGE_LABEL: Record<CareerStage, string> = { entry: "Entry level", early: "Early career", mid: "Mid level", senior: "Senior" };
/** The stage you set, or early career. */
export const stageOf = (s: { careerStage?: CareerStage }): CareerStage => s.careerStage ?? "early";

/** The most years of experience a posting may ask for. Raise it in Settings as you gain experience. */
export const MAX_YEARS_DEFAULT = 3;

/**
 * What Tyler brings besides engineering (his words, 24 Nov 2026). Every agent that writes for him
 * may use it as an angle; none may present it as engineering experience. Settings can reword it.
 */
export const BACKGROUND_DEFAULT = "About 10 years of professional experience in business administration, client-facing work and stakeholder interaction, alongside 1 to 3 years of hands-on engineering.";

export const backgroundOf = (s: Pick<Settings, "careerBackground">): string => (s.careerBackground ?? "").trim().slice(0, 400) || BACKGROUND_DEFAULT;

/** How an agent may use it: as a strength for roles that value it, and never as engineering years. */
export const backgroundRule = (background: string): string =>
  `Their wider background: ${background} Use it as a strength where the role values it (working with customers, stakeholders, operations or the business). Never count it as years of engineering experience.`;

export const maxYearsOf = (s: Pick<Settings, "careerMaxYears">): number => {
  const n = s.careerMaxYears;
  return typeof n === "number" && n >= 0 && n <= 15 ? Math.floor(n) : MAX_YEARS_DEFAULT;
};

export type LevelFit =
  /** Junior, associate, entry level, level I or II, or it asks for no more years than your limit. */
  | "target"
  /** Nothing says: no level in the title and no years stated. Kept, with a note to check. */
  | "check"
  /** Senior, staff, lead, level III+, or it asks for more years than your limit. Ignored. */
  | "above"
  /** An internship: below the level you apply at (unless you are at entry level). */
  | "below";

export interface LevelVerdict {
  fit: LevelFit;
  /** The years of experience it asks for, when it says. */
  years: number | null;
  /** Why, in a few words, for a card or a model. */
  why: string;
  /** What put it above your level: its title or seniority, the years it asks for, or its pay. Only on "above". */
  cause?: "title" | "mid-title" | "years" | "pay";
}

/** What levelFit needs: your stage, your years limit and your pay target (0 = none). */
export interface LevelPrefs {
  stage: CareerStage;
  maxYears: number;
  target: number;
}

/** The most years a posting may ask for at a stage: entry 1, early your limit, mid at least 5, senior none. */
export function stageYears(stage: CareerStage, maxYears: number): number | null {
  if (stage === "entry") return 1;
  if (stage === "mid") return Math.max(maxYears, 5);
  return stage === "senior" ? null : maxYears;
}

/** What is known of a posting. Pay is the yearly base pay; variable pay never goes in. */
export interface LevelPosting {
  title: string;
  text?: string;
  seniority?: string | null;
  yearsMin?: number | null;
  payMin?: number | null;
  payMax?: number | null;
}

/** The fewest years the market record reads as senior when a title states no level (techMarket.levelFrom). */
export const SENIOR_FROM_YEARS = 5;

const MID_WORDS = /\b(mid[- ]?level|intermediate)\b/i;
const INTERN = /\binterns?(hip)?\b/i;

/**
 * The one level rule. Title checks come first (a too-senior title or seniority, a senior title,
 * level III+, mid-level wording, level II, an intern), then the years a posting asks for (they
 * win over a junior title), then a junior or level II title. A posting that states neither level
 * nor years is kept as "check", unless its lowest pay is 1.5 times your target, which a role at
 * your level does not pay.
 */
export function levelFit(p: LevelPosting, prefs: LevelPrefs): LevelVerdict {
  const { stage } = prefs;
  const years = (p.text ? yearsAsked(p.text) : null) ?? p.yearsMin ?? null;
  const above = (why: string, cause: "title" | "mid-title" | "years" | "pay" = "title"): LevelVerdict => ({ fit: "above", years, why, cause });
  const sen = (p.seniority ?? "").toLowerCase().trim();
  const low = stage === "entry" || stage === "early";
  if (tooSeniorTitle(p.title) || sen === "staff+" || sen === "manager") return above("a staff, lead, director or manager title");
  // A senior seniority beside SENIOR_FROM_YEARS or more years may have been read from those years
  // (techMarket.levelFrom): then the years and the title decide. Beside fewer, the title stated it.
  const seniorField = sen === "senior" && (years === null || years < SENIOR_FROM_YEARS);
  if ((isSenior(p.title) || seniorField) && stage !== "senior") return above("a senior title");
  const level = titleLevel(p.title);
  if (level === "upper" && low) return above("a level III or higher title");
  if (MID_WORDS.test(p.title) && low) return above("a mid-level title", "mid-title");
  if (level === "mid" && stage === "entry") return above("a level II (mid-level) title", "mid-title");
  if ((INTERN.test(p.title) || sen === "intern") && stage !== "entry") return { fit: "below", years, why: "an internship" };
  const limit = stageYears(stage, prefs.maxYears);
  if (years !== null) {
    if (limit !== null && years > limit) return above(`asks for ${years}+ years of experience (your limit is ${limit})`, "years");
    return { fit: "target", years, why: `asks for ${years} year${years === 1 ? "" : "s"} of experience` };
  }
  // A level the stage accepts, named in the title or seniority: mid-level wording at mid or senior,
  // an internship at entry, a senior title at senior, level III or higher at mid and senior.
  if (MID_WORDS.test(p.title) || INTERN.test(p.title) || sen === "intern" || isSenior(p.title) || sen === "senior" || level === "upper") return { fit: "target", years, why: "a level named in the title that fits your stage" };
  if (level === "early" || sen === "junior") return { fit: "target", years, why: "a junior, associate or entry-level title" };
  if (level === "mid" || sen === "mid") return { fit: "target", years, why: "a level II (mid-level) title" };
  if (paysAboveLevel(p.payMin, prefs.target)) return above("pays far above a role at your level", "pay");
  return { fit: "check", years, why: "Level not stated: no level in the title and no years" };
}

/**
 * Where a posting sits against your level, from its title, what is known of its text and the
 * years a feed read from its whole description (RawJob.yearsMin: the text a posting keeps is
 * 240 characters and the requirement sits below that; audit, 25 Nov 2026). `text` is whatever is
 * known of the posting: its description, or an apply kit's lines ("Asks for: 3+ years of
 * experience"). It is levelFit with no pay target: callers that know the pay call levelFit.
 */
export function levelVerdict(title: string, text: string, maxYears: number = MAX_YEARS_DEFAULT, yearsKnown?: number | null, stage: CareerStage = "early"): LevelVerdict {
  return levelFit({ title, text, yearsMin: yearsKnown }, { stage, maxYears, target: 0 });
}

/**
 * What the nightly sweep and its button may clear: a senior, staff, lead or manager title, a level
 * III+ title, or years over your limit. Not a mid-level word in the title and not pay: those are
 * left out of lists and rankings, never dismissed (nothing is dismissed on a new reading).
 */
export const sweepable = (v: LevelVerdict): boolean => v.fit === "above" && v.cause !== "mid-title" && v.cause !== "pay";

/**
 * What the sweep clears at your stage: sweepable there and at early career too, so changing the
 * stage can never widen what is dismissed (at entry the years limit is 1, and a night at Entry
 * must not reject queued jobs asking 2 or 3 years).
 */
export function clearable(p: LevelPosting, maxYears: number, stage: CareerStage): boolean {
  const at = (s: CareerStage) => sweepable(levelFit(p, { stage: s, maxYears, target: 0 }));
  return at(stage) && (stage === "early" || at("early"));
}

/** True when a posting is above your level and should be ignored. */
export const aboveLevel = (title: string, text: string, maxYears: number = MAX_YEARS_DEFAULT, yearsKnown?: number | null, stage: CareerStage = "early"): boolean => levelVerdict(title, text, maxYears, yearsKnown, stage).fit === "above";

/** The rule as one sentence: what a reader, a prompt or Claude is told. */
export function levelRule(maxYears: number = MAX_YEARS_DEFAULT, stage: CareerStage = "early"): string {
  const limit = stageYears(stage, maxYears);
  if (stage === "entry") return "Level: entry-level technical and engineering roles (internships, junior, associate, level I) that ask for 1 year of experience or less. Ignore level II and above, mid-level, senior, staff, lead and manager roles, and any posting asking for 2 or more years.";
  if (stage === "mid") return `Level: mid-level technical and engineering roles (junior, level II or III, mid-level) that ask for up to ${limit} years of experience. Ignore senior, staff, lead and manager roles, and any posting asking for ${(limit ?? 0) + 1} or more years.`;
  if (stage === "senior") return "Level: senior technical and engineering roles (senior titles, any years of experience). Ignore staff, principal, lead, director and manager roles.";
  return `Level: early-career technical and engineering roles (junior, associate, level I or II) that ask for 1 to ${maxYears} years of experience. Ignore titles that say mid-level or level III, senior, staff, lead and manager roles, and any posting asking for ${maxYears + 1} or more years.`;
}

/** The second lever from the funnel: what a tailoring agent is told about wording. */
export const KEYWORD_RULE = "Use the posting's own words for each skill and requirement the person really has (the screen matches keywords). Never add a keyword for something they have not done.";

export const FIT_LABEL: Record<LevelFit, string> = { target: "Your level", check: "Level not stated", above: "Above your level", below: "Below your level" };
