// Staffing agencies (owner's request, 30 Nov 2026): a memo pointed to True Talent Solutions
// Partners, an agency, as if it were the employer. Agency posts are marked so direct-hire jobs
// stand apart, and the memo points only to direct employers.
//
// Rules only: known agency names, then words agencies use in their own names. Pure; no I/O.

/** How far an agency's job ranks below a direct employer's, in every ranking (Top 10, Scout). */
export const AGENCY_PENALTY = 10;

/** Known staffing and recruiting firms, lowercase, matched as whole words in the company name. */
export const STAFFING_FIRMS: readonly string[] = [
  "robert half",
  "teksystems",
  "insight global",
  "kforce",
  "randstad",
  "adecco",
  "aerotek",
  "actalent",
  "apex systems",
  "akkodis",
  "modis",
  "experis",
  "manpower",
  "kelly services",
  "beacon hill",
  "motion recruitment",
  "jobot",
  "cybercoders",
  "hays",
  "michael page",
  "collabera",
  "the judge group",
  "vaco",
  "addison group",
  "mondo",
  "system one",
  "allegis",
  "talentburst",
  "diverse lynx",
  "true talent",
];

/** Words agencies put in their own names. */
const AGENCY_WORDS = /\b(staffing|recruit(?:ing|ers|ment)|talent (?:solutions|partners|group)|employment (?:agency|services)|placement services|workforce solutions)\b/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FIRMS = new RegExp(`\\b(?:${STAFFING_FIRMS.map(escape).join("|")})\\b`, "i");

/** True when the company looks like a staffing or recruiting agency rather than the employer. */
export function isStaffingAgency(company: string | null | undefined): boolean {
  if (!company) return false;
  return FIRMS.test(company) || AGENCY_WORDS.test(company);
}
