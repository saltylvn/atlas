# The Western U.S. view

Asked for on 25 Nov 2026: find jobs on the western side of the country, remote ones included, and
show them in their own section. Decided the same day: **no senior roles**, the pay target from Settings,
and two new sources (Adzuna by state, and a list of western company boards).

Market → **Western U.S.** (`/career/market?view=west`).

## What it shows

- Jobs at your level, seen in the last 7 days, of three kinds:
  - in a western state (on-site, hybrid, or the posting does not say);
  - remote and limited to western states, or to Pacific or Mountain time;
  - remote and open across the U.S.
- How many reach your salary target (Settings), the median pay, and a count for each of the 13 states. A state with no jobs is shown with 0, so gaps are visible.
- A list of jobs to look at: at your target first, then pay not stated, then below it. A stated level comes first, then the newest. At most four from one company.
- What was left out, counted: senior titles, postings asking for too many years, internships, and postings with no level stated that pay far above the target.

## Rules (all in `lib/domain/west.ts`, pure and tested)

| Rule | Why |
| --- | --- |
| The West is the Census West region: WA, OR, CA, NV, ID, MT, WY, UT, CO, AZ, NM, AK, HI. | One standard definition; it is the Pacific and Mountain states. |
| It is a view over `tech_postings`, not a new stored region. | Nothing stored changes, so it is reversible and the other tabs are untouched. |
| Senior, staff, lead and manager titles are out. So is a posting asking for more years than your level rule. | "No senior roles." |
| With no level and no years stated, pay above 1.6 times the target reads as senior. | Most titles state no level. The first live read listed $500k research roles as "at your level"; this rule took the median from $190k to $122k. |
| Only your kinds of role, plus software and solutions always. | The goal is a software or solutions engineer role, whatever the role list says. |

## Sources added

- **Western companies** (`lib/domain/westSeed.ts`): 17 company boards in Arizona, Colorado, Idaho, Montana, Nevada, Oregon and Washington, read through the board readers Atlas already has. Each was checked live on 25 Nov 2026. Market only: their jobs never show as your matches. None was found for New Mexico or Wyoming.
- **Adzuna by state** (`lib/integrations/jobFeeds.ts`): one search a day for each of 11 western states, alternating "software engineer" and "solutions engineer", on top of the 5 national searches. About 16 calls a day. It runs only when `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` are set in Vercel.
- **Better reading of places** (`lib/domain/places.ts`): "Austin, TX (Hybrid)" and "Seattle, WA or Remote" now give their state (they gave none), and a location limited to Pacific or Mountain time gives that zone's states.

## Not doing

- Paid data, or LinkedIn, Indeed and Glassdoor (their terms forbid automated reading).
- Changing what is stored: senior roles are still recorded for the market figures on the other tabs.
- Showing these jobs as matches or queueing them. This view is for looking; applying stays on Apply.
- Jobs open beyond the U.S. They stay on the International tab.

## Not yet verified

- Adzuna's `where` search has not run: no key is set. Its free limit is not published; a third-party guide says about 1,000 calls a month, and this uses about 480. "Washington" as a place name may also match Washington, DC; check the first run.
- Production numbers. The view was checked in demo mode against live public feeds on 25 Nov 2026 (163 jobs at level, 8 of 13 states).
