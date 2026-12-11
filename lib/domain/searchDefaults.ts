// The job search's shipped defaults, in a module with no imports: searchProfile.ts, careerAgent.ts,
// levelPolicy.ts and workplace.ts import each other in a loop, and workplace.ts reads these while it
// loads, so they must not depend on that loop's order (a production build failed on it).

export const SEARCH_DEFAULTS = {
  /** Posted pay that tops out under this rules a posting out. */
  salaryFloor: 100_000,
  /** The base pay you are aiming at. A posting that reaches it ranks higher. */
  salaryTarget: 120_000,
  home: "Salt Lake City, UT",
  /** The longest one-way drive you will make for hybrid or on-site work, in minutes. */
  maxCommuteMin: 45,
} as const;
