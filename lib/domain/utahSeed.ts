// Utah tech companies with a public job board. Two uses (owner's choice, 23 Nov 2026):
//   - the Scout reads each one every sync for the market record ("Utah companies" on the Data
//     Pipeline page), so the Utah local view rests on more than the companies you watch; those
//     jobs never show as your matches;
//   - the Jobs page suggests them for the watchlist. Nothing here is watched until you press Watch.
//
// Each board was checked on 22 Nov 2026 by reading its public API: it answered, listed open
// jobs, and those jobs were in Utah or remote in the U.S. Two same-name boards that were other
// companies (posting in Texas and Louisiana) were left out. Boards move; a suggestion whose
// board stops answering shows under "Unavailable" once watched, like any other.

import type { JobBoard } from "./types";

export interface SeedCompany {
  company: string;
  board: JobBoard;
  slug: string;
  /** Where it is, in a few words. */
  where: string;
}

export const UTAH_SEED: readonly SeedCompany[] = [
  { company: "Qualtrics", board: "greenhouse", slug: "qualtrics", where: "Provo" },
  { company: "Podium", board: "greenhouse", slug: "podium81", where: "Lehi" },
  { company: "Weave", board: "ashby", slug: "weave", where: "Lehi" },
  { company: "Lucid Software", board: "greenhouse", slug: "lucidsoftware", where: "Salt Lake City" },
  { company: "Instructure", board: "ashby", slug: "instructure", where: "Salt Lake City, hires remote" },
  { company: "Entrata", board: "lever", slug: "entrata", where: "Lehi" },
  { company: "Vivint", board: "smartrecruiters", slug: "vivint", where: "Provo" },
  { company: "Recursion", board: "greenhouse", slug: "recursionpharmaceuticals", where: "Salt Lake City" },
  { company: "Filevine", board: "lever", slug: "filevine", where: "Salt Lake City" },
  { company: "Pattern", board: "lever", slug: "pattern", where: "Lehi" },
  { company: "Route", board: "greenhouse", slug: "route", where: "Lehi" },
  { company: "Neighbor", board: "lever", slug: "neighbor", where: "Lehi" },
  { company: "Awardco", board: "greenhouse", slug: "awardco", where: "Lindon" },
  { company: "Canopy", board: "greenhouse", slug: "canopytax", where: "Draper" },
  // Added 29 Nov 2026 (owner's request for more Utah employers), each board read that day and
  // listing jobs in Utah. Same-name boards posting nowhere in Utah were left out.
  { company: "DigiCert", board: "greenhouse", slug: "digicert", where: "Lehi" },
  { company: "JobNimbus", board: "greenhouse", slug: "jobnimbus", where: "Lehi" },
  { company: "MX", board: "greenhouse", slug: "mxtechnologiesinc", where: "Lehi" },
  { company: "TaxBit", board: "greenhouse", slug: "taxbit", where: "Draper, hires remote" },
  { company: "Nomi Health", board: "lever", slug: "nomihealth", where: "Orem, hires remote" },
  { company: "HireVue", board: "smartrecruiters", slug: "hirevue", where: "South Jordan" },
  { company: "MasterControl", board: "greenhouse", slug: "mastercontrol", where: "Salt Lake City" },
  { company: "Cricut", board: "smartrecruiters", slug: "cricut", where: "South Jordan" },
  { company: "SoFi", board: "greenhouse", slug: "sofi", where: "Cottonwood Heights office" },
  { company: "BILL", board: "greenhouse", slug: "billcom", where: "Draper office" },
  { company: "Nearmap", board: "smartrecruiters", slug: "nearmap", where: "Lehi (U.S. office)" },
  { company: "RainFocus", board: "lever", slug: "rainfocus", where: "Lehi" },
  { company: "Kiln", board: "bamboohr", slug: "kiln", where: "Lehi" },
  { company: "ObservePoint", board: "bamboohr", slug: "observepoint", where: "Provo" },
  // Added 30 Nov 2026 (owner's request: Salt Lake City first). Salt Lake City offices of companies
  // based elsewhere, found by a web search of the job boards and each board read that day.
  { company: "iCapital", board: "greenhouse", slug: "icapitalnetwork", where: "Salt Lake City office" },
  { company: "Bluestaq", board: "greenhouse", slug: "bluestaq", where: "Salt Lake City office" },
  { company: "Arva Intelligence", board: "greenhouse", slug: "arvaintelligence", where: "Salt Lake City office" },
  { company: "Bolo AI", board: "greenhouse", slug: "boloai", where: "Salt Lake City area, remote" },
  { company: "Teiko", board: "ashby", slug: "teiko", where: "Salt Lake City office" },
  // Workday career sites (lib/domain/workday.ts): only their Utah jobs are read, the newest 60 a sync.
  // Each site was read on 30 Nov 2026 and listed jobs at Utah locations.
  { company: "Intermountain Health", board: "workday", slug: "imh.wd108/intermountaincareers", where: "Salt Lake City and statewide" },
  { company: "WGU", board: "workday", slug: "wgu.wd5/external", where: "Salt Lake City (Millcreek)" },
  { company: "CHG Healthcare", board: "workday", slug: "chghealthcare.wd1/external", where: "Salt Lake City and Midvale" },
  { company: "O.C. Tanner", board: "workday", slug: "octanner.wd501/o_c_tanner", where: "Salt Lake City" },
  { company: "eBay", board: "workday", slug: "ebay.wd5/apply", where: "Salt Lake City (Draper) office" },
  { company: "Motorola Solutions", board: "workday", slug: "motorolasolutions.wd5/careers", where: "Salt Lake City and West Valley City" },
  { company: "Hexcel", board: "workday", slug: "hexcel.wd5/hexcelcareers", where: "Salt Lake City (West Valley)" },
  { company: "Northrop Grumman", board: "workday", slug: "ngc.wd1/northrop_grumman_external_site", where: "Salt Lake City, Clearfield, Roy" },
  { company: "Adobe", board: "workday", slug: "adobe.wd5/external_experienced", where: "Lehi" },
];

/** The suggestions you are not watching yet. */
export function suggestedUtah(watched: readonly { board: JobBoard; slug: string }[]): SeedCompany[] {
  return UTAH_SEED.filter((s) => !watched.some((w) => w.board === s.board && w.slug === s.slug));
}
