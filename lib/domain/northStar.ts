// The north star for Atlas's growth and mentorship (owner's words, 29 Nov 2026): optimization, and
// landing a well-paid job as an early-career engineer. Every growth and mentor agent measures and
// advises against it first; the Growth tab shows it at the top. Change it here, nowhere else.
//
// Pure: constants and one line of text. No I/O.

export const NORTH_STAR = {
  /** The offer that counts as reaching it: base salary a year, in U.S. dollars. */
  salary: 100_000,
  /** The level: early career, not senior. */
  level: "early-career engineer",
  /** How to get there: optimize your skills, materials and systems, one measured step at a time. */
  method: "optimization",
} as const;

/** The north star in one sentence, for pages and for the mentor agents' prompts. */
export function northStarLine(): string {
  return `North star: ${NORTH_STAR.method}, and landing a well-paid job as an ${NORTH_STAR.level} in one of your target roles. Every growth and mentoring step should move you closer to that offer.`;
}
