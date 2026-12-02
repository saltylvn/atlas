// Salt Lake City first (owner's request, 30 Nov 2026): on Market's Utah tab, the Salt Lake area's
// jobs come before the rest of Utah. The area is Salt Lake County (with North Salt Lake, at its
// edge); Utah County (Lehi to Provo) and the north (Davis, Weber, Cache) follow, then the rest.
//
// Pure: postings in, areas and the newest Salt Lake area jobs out. No I/O.

import { judge, type FitJudgement, type FitRulesT } from "./fitRules";
import { roleFor } from "./careerAgent";
import { isStaffingAgency } from "./staffing";
import type { TargetRole } from "./targetRoles";
import type { TechPosting } from "./techMarket";
import type { CareerStage } from "./levelPolicy";
import { levelCut } from "./west";

export type Area = "salt-lake" | "utah-county" | "north" | "elsewhere" | "unnamed";

export const AREA_LABEL: Record<Area, string> = {
  "salt-lake": "Salt Lake area",
  "utah-county": "Utah County (Lehi to Provo)",
  north: "North (Ogden, Layton, Logan)",
  elsewhere: "Elsewhere in Utah",
  unnamed: "No city named",
};

const SALT_LAKE = new Set(["Salt Lake City", "South Salt Lake", "North Salt Lake", "West Valley City", "Cottonwood Heights", "South Jordan", "West Jordan", "Taylorsville", "Holladay", "Millcreek", "Midvale", "Murray", "Sandy", "Draper", "Riverton", "Salt Lake City", "Bluffdale"]);
const UTAH_COUNTY = new Set(["Lehi", "American Fork", "Pleasant Grove", "Lindon", "Orem", "Provo", "Vineyard", "Saratoga Springs", "Eagle Mountain", "Cedar Hills", "Highland", "Alpine", "Springville", "Spanish Fork", "Mapleton", "Payson"]);
const NORTH = new Set(["Ogden", "Layton", "Clearfield", "Farmington", "Bountiful", "Kaysville", "Logan"]);

/** The area of a Utah city (lib/domain/places.ts names), or "unnamed". */
export function areaOf(city: string | null | undefined): Area {
  if (!city) return "unnamed";
  if (SALT_LAKE.has(city)) return "salt-lake";
  if (UTAH_COUNTY.has(city)) return "utah-county";
  if (NORTH.has(city)) return "north";
  return "elsewhere";
}

export const AREAS: readonly Area[] = ["salt-lake", "utah-county", "north", "elsewhere", "unnamed"];
/**
 * Salt Lake area jobs shown before "Show all". Every job is returned (30 Nov 2026: 92 of 105 tied
 * on the same first-seen day and a hard cap of 10 hid Intermountain's).
 */
export const SLC_JOBS = 10;

export interface SaltLakeView {
  areas: { area: Area; label: string; n: number }[];
  /**
   * Salt Lake area jobs: those that fit you first, direct employers before agencies, then newest.
   * atLevel: one of your target roles, not above your level and not asking more years than you set
   * (tightened 30 Nov 2026: a hardware project manager was marked). agency: a staffing firm posted it.
   */
  jobs: { posting: TechPosting; atLevel: boolean; agency: boolean; fit?: FitJudgement }[];
  total: number;
  /** Salt Lake area share of the Utah jobs that name a city. */
  share: number | null;
}

/**
 * The view's Utah jobs by area, Salt Lake first, and its newest Salt Lake area jobs. Without target
 * roles no job is marked as fitting: the level alone said yes to almost everything.
 */
export function saltLakeFirst(active: readonly TechPosting[], maxYears: number, target: number, roles: readonly TargetRole[] = [], rules?: FitRulesT, stage: CareerStage = "early"): SaltLakeView {
  const utah = active.filter((p) => p.region === "utah");
  const by = new Map<Area, number>();
  for (const p of utah) by.set(areaOf(p.city), (by.get(areaOf(p.city)) ?? 0) + 1);
  const named = utah.length - (by.get("unnamed") ?? 0);
  const slc = utah.filter((p) => areaOf(p.city) === "salt-lake");
  const jobs = slc
    .map((posting) => ({
      posting,
      atLevel: roles.length > 0 && roleFor(posting.title, [...roles]) !== null && levelCut(posting, maxYears, target, stage) === "ok",
      agency: isStaffingAgency(posting.company),
      // Your fit rules tag each job; a Never job is marked, not removed, so the area counts stay whole.
      ...(rules ? { fit: judge(posting.fitFacts, rules, { title: posting.title, company: posting.company, skills: posting.skills }) } : {}),
    }))
    .sort((a, b) => Number(b.atLevel) - Number(a.atLevel) || Number(a.agency) - Number(b.agency) || b.posting.firstSeen.localeCompare(a.posting.firstSeen) || a.posting.title.localeCompare(b.posting.title));
  return {
    areas: AREAS.map((area) => ({ area, label: AREA_LABEL[area], n: by.get(area) ?? 0 })).filter((a) => a.n > 0 || a.area === "salt-lake"),
    jobs,
    total: slc.length,
    share: named ? slc.length / named : null,
  };
}
