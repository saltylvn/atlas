// Workday career sites (owner's choice, 30 Nov 2026): most large Salt Lake City employers post on
// Workday (Intermountain Health, WGU, CHG Healthcare, Northrop Grumman, Adobe in Lehi), which the
// other seven board systems never reach. Each Workday site has a public job search, the same JSON
// its own careers page loads; no sign-in, no key. Atlas reads only a site's Utah jobs: it asks for
// the site's location list first, keeps the Utah ones, then reads up to a few pages of those jobs.
//
// A Workday board's slug is "tenant.wdN/site", from its address:
//   https://wgu.wd5.myworkdayjobs.com/External  ->  "wgu.wd5/external"
//
// Pure: slugs, hosts, request bodies and the reading of answers. The fetching is in
// lib/integrations/jobBoards.ts.

import { addDays } from "./dates";
import { statesOf, utahCityOf } from "./places";
import type { LocalDate } from "./types";

/** "wgu.wd5/external": tenant, data center, site. Lowercase; Workday reads paths without case. */
export const WORKDAY_SLUG = /^[a-z0-9][a-z0-9-]{0,40}\.wd\d{1,3}\/[a-z0-9_-]{1,60}$/;
/** Jobs per page, Workday's own most. */
export const WORKDAY_PAGE = 20;
/**
 * What each sync reads at a site's Utah locations, in pages: the newest jobs, then the newest that
 * match "engineer", so tech roles at a mostly clinical or retail employer are not buried. Five
 * requests per site at most, counting the location list.
 */
export const WORKDAY_SEARCHES: readonly { searchText: string; pages: number }[] = [
  { searchText: "", pages: 2 },
  { searchText: "engineer", pages: 2 },
];

/**
 * Utah sites a tenant names by building, not city, so the city check misses them. Keyed by tenant;
 * each key is part of the location name, matched without case. Intermountain's IT and finance staff
 * sit at Lake Park and Key Bank Tower.
 */
export const WORKDAY_UTAH_PLACES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  imh: {
    "Lake Park Building": "West Valley City",
    "Key Bank Tower": "Salt Lake City",
    "Intermountain Medical Center": "Murray",
    "LDS Hospital": "Salt Lake City",
    "Primary Childrens Hospital": "Salt Lake City",
    "McKay-Dee Hospital": "Ogden",
    "Alta View Hospital": "Sandy",
    "Park City Hospital": "Park City",
  },
};

/** A tenant's building name as "Lake Park Building, West Valley City, UT"; null when it is not one of its known Utah sites. */
export function knownUtahPlace(tenant: string, place: string): string | null {
  const known = WORKDAY_UTAH_PLACES[tenant];
  if (!known) return null;
  const p = place.toLowerCase();
  for (const [name, city] of Object.entries(known)) if (p.includes(name.toLowerCase())) return `${place}, ${city}, UT`;
  return null;
}

export interface WorkdaySite {
  tenant: string;
  wd: string;
  site: string;
  host: string;
}

export function parseWorkdaySlug(slug: string): WorkdaySite | null {
  if (!WORKDAY_SLUG.test(slug)) return null;
  const [tw, site] = slug.split("/") as [string, string];
  const [tenant, wd] = tw.split(".") as [string, string];
  return { tenant, wd, site, host: `${tenant}.${wd}.myworkdayjobs.com` };
}

/**
 * A Workday careers address or a slug, as a slug: "https://wgu.wd5.myworkdayjobs.com/en-US/External/job/..."
 * -> "wgu.wd5/external". Null when it is neither.
 */
export function workdaySlugFrom(input: string): string | null {
  const s = input.trim().toLowerCase();
  if (WORKDAY_SLUG.test(s)) return s;
  const m = /^(?:https?:\/\/)?([a-z0-9][a-z0-9-]{0,40})\.(wd\d{1,3})\.myworkdayjobs\.com\/(?:[a-z]{2}-[a-z]{2}\/)?([a-z0-9_-]{1,60})(?:[/?#]|$)/.exec(s);
  if (!m) return null;
  const slug = `${m[1]}.${m[2]}/${m[3]}`;
  return WORKDAY_SLUG.test(slug) ? slug : null;
}

/** The site's job search: POSTed to, with a JSON body. */
export const workdayJobsUrl = (w: WorkdaySite): string => `https://${w.host}/wday/cxs/${w.tenant}/${w.site}/jobs`;

export function workdayBody(locations: readonly string[], offset: number, searchText = ""): string {
  return JSON.stringify({ appliedFacets: locations.length ? { locations } : {}, limit: WORKDAY_PAGE, offset, searchText });
}

/** True when a place names Utah: a Utah city, "Utah" or ", UT". */
export const namesUtahPlace = (place: string): boolean => utahCityOf(place) !== null || statesOf(place).includes("UT") || /\bHill AFB\b/i.test(place);

interface FacetValue {
  descriptor?: string;
  id?: string;
  facetParameter?: string;
  values?: FacetValue[];
}

/**
 * The site's Utah locations, from its facet list (nested under "locationMainGroup" on most sites).
 * A known building comes back with its city: "Key Bank Tower, Salt Lake City, UT".
 */
export function utahLocations(facets: unknown, tenant = ""): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  const walk = (vs: unknown, inLocations: boolean) => {
    if (!Array.isArray(vs)) return;
    for (const v of vs as FacetValue[]) {
      if (!v || typeof v !== "object") continue;
      if (Array.isArray(v.values)) walk(v.values, v.facetParameter === "locations");
      else if (inLocations && typeof v.id === "string" && typeof v.descriptor === "string") {
        const name = namesUtahPlace(v.descriptor) ? v.descriptor : knownUtahPlace(tenant, v.descriptor);
        if (name) out.push({ id: v.id, name });
      }
    }
  };
  walk(facets, false);
  return out.slice(0, 50);
}

/** "Posted 11 Days Ago" as a date; "30+ Days Ago" as 30 days. Null when it cannot be read. */
export function postedDate(postedOn: string | undefined, today: LocalDate): LocalDate | null {
  if (!postedOn) return null;
  if (/today/i.test(postedOn)) return today;
  if (/yesterday/i.test(postedOn)) return addDays(today, -1);
  const n = /(\d+)\+?\s+days?\s+ago/i.exec(postedOn);
  return n ? addDays(today, -Math.min(Number(n[1]), 365)) : null;
}

/**
 * Where a job is, in words. Workday writes "2 Locations" for a job in more than one place; the
 * first place is the first part of its address ("/job/Midvale-UT/..."). The read asked for Utah
 * jobs only, so when neither names Utah the Utah sites are named instead.
 */
export function workdayPlace(locationsText: string, externalPath: string, utahNames: readonly string[], tenant = ""): string {
  const many = /^(\d+)\s+locations$/i.exec(locationsText.trim());
  if (!many && namesUtahPlace(locationsText)) return locationsText;
  const known = many ? null : knownUtahPlace(tenant, locationsText);
  if (known) return known;
  const first = decodeURIComponent(/^\/job\/([^/]+)\//.exec(externalPath)?.[1] ?? "").replace(/-+/g, " ").replace(/\s+(UT|Utah)$/i, ", $1").trim();
  const more = many ? ` (${many[1]} locations)` : "";
  if (first && namesUtahPlace(first)) return `${first}${more}`;
  const firstKnown = first ? knownUtahPlace(tenant, first) : null;
  if (firstKnown) return `${firstKnown}${more}`;
  const utah = utahNames.length === 1 ? utahNames[0]! : "Utah";
  return `${namesUtahPlace(utah) ? utah : `${utah}, Utah`}${more}`;
}
