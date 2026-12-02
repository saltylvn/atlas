// Tech companies in the western states (outside Utah, which has its own list) with a public job
// board. The Scout reads each one every sync for the market record ("Western companies" on the
// Data Pipeline page), so the Western U.S. view rests on more than remote boards and California.
// Their jobs never show as your matches.
//
// Why: an audit on 25 Nov 2026 found the stored postings named Arizona 3 times, Oregon once, and
// Idaho, Nevada, Montana, New Mexico and Wyoming not at all.
//
// Each board was checked on 25 Nov 2026 by reading its public API: it answered, listed open jobs,
// and those jobs were in a western state or remote in the U.S. Boards that did not answer, listed
// nothing, or hired mostly elsewhere were left out. None was found for New Mexico or Wyoming.
// Boards move; one that stops answering is counted as not read, like any other.

import type { SeedCompany } from "./utahSeed";
import type { JobBoard } from "./types";

export const WEST_SEED: readonly SeedCompany[] = [
  { company: "Axon", board: "greenhouse", slug: "axon", where: "Scottsdale, Arizona" },
  { company: "Nextiva", board: "greenhouse", slug: "nextiva", where: "Scottsdale, Arizona" },
  { company: "Fivetran", board: "greenhouse", slug: "fivetran", where: "Denver, Colorado, and Oakland" },
  { company: "Guild", board: "greenhouse", slug: "guild", where: "Denver, Colorado" },
  { company: "Automox", board: "greenhouse", slug: "automox", where: "Boulder, Colorado, hires remote" },
  { company: "Truckstop", board: "greenhouse", slug: "truckstop", where: "Boise, Idaho" },
  { company: "TensorWave", board: "ashby", slug: "tensorwave", where: "Las Vegas, Nevada" },
  { company: "Customer.io", board: "greenhouse", slug: "customerio", where: "Portland, Oregon, hires remote" },
  { company: "Airship", board: "greenhouse", slug: "airship", where: "Portland, Oregon, hires remote" },
  { company: "Jama Software", board: "greenhouse", slug: "jamasoftware", where: "Portland, Oregon, hires remote" },
  { company: "Outreach", board: "lever", slug: "outreach", where: "Seattle, Washington" },
  { company: "Amperity", board: "greenhouse", slug: "amperity", where: "Seattle, Washington" },
  { company: "Tanium", board: "greenhouse", slug: "tanium", where: "Kirkland, Washington, hires remote" },
  { company: "Truveta", board: "greenhouse", slug: "truveta", where: "Seattle, Washington" },
  { company: "iSpot.tv", board: "greenhouse", slug: "ispottv", where: "Bellevue, Washington" },
  { company: "onX", board: "greenhouse", slug: "onxmaps", where: "Bozeman and Missoula, Montana" },
  { company: "Submittable", board: "greenhouse", slug: "submittable", where: "Missoula, Montana, hires remote" },
];

/** The western companies you are not already watching (a watched one is read once, as a company board). */
export function suggestedWest(watched: readonly { board: JobBoard; slug: string }[]): SeedCompany[] {
  return WEST_SEED.filter((s) => !watched.some((w) => w.board === s.board && w.slug === s.slug));
}
