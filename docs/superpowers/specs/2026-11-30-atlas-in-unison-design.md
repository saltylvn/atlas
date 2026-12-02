# Atlas in unison (design, 30 Nov 2026)

Tyler's request: "seamless collaboration across Atlas and all the tabs". Avoid redundancy, have things work hand in hand and share data, and involve the Mentor when it adds value. Built subagent-driven. Source: a read-only audit of every tab by four agents (Daily, Career, Growth/People/News, System).

## The problem in one line

Atlas computes the same things in different ways in different places, so tabs disagree. Examples:
- **"At your level"** is defined five ways.
- **Skill gaps** are worked out five ways.
- **Follow-up due** has three rules.
- **Calendar** is read by three readers.
- **Each agent** loads its own career data, over different time windows.

Tabs also don't hand off. Interviews never reach Plan, Mentor actions never become tasks, and contacts have no employer, so referrals only come from a name appearing in notes.

## Value check against live data (30 Nov 2026, Tyler's ask: "make sure this brings me value")

The goal is clear insight into the market and matches for his target settings and roles. Read-only counts from production, postings seen in the last 7 days:

| Fact | Count | What it means for the build |
|---|---|---|
| Active postings | 4,406 | |
| Senior and above | 2,808 (64%) | The level rule is the biggest filter by far; it must be one rule |
| Junior or intern | 246 (6%) | The real pool for an Early stage is small |
| No level and no years stated | 1,042 (24%) | Four times the junior pool. How unknowns are handled decides match quality more than anything else |
| State pay | 1,928 (44%) | Over half state none |
| Top of range reaches the target / midpoint does | 1,850 / 1,816 | The pay rule changes 34 jobs: settled, low stakes |
| Have skills read | 2,603 (59%) | 41% were read by title only, so fit tags will say "not listed" |
| Applications / replies / rejections | 24 / 0 / 11 | No positive outcome yet: nothing to learn a ranking from |

**What this changes:**
1. **Unknown level is the first problem to solve.** A no-level, no-years posting is kept but ranked under known fits and tagged "level not stated". Where a board gives a description, the Scout reads the years (it already can; coverage is the gap).
2. **Outcomes → ranking is deferred.** With 0 replies in 24 applications it would learn noise. Instead the Mentor gets the 11 rejections by level and source, to say what they have in common.
3. **A "Your reachable market" funnel is added** (the clear insight Tyler asked for): all postings → at your stage → in your target roles → pass your fit rules → reach your pay target, each step with its count and what it removed. It shows which setting costs the most jobs.
4. **System clean-ups are cut from this work** (health summaries, agent rosters, time-label helpers, run lineage, the declarative pipeline). They add no market insight or matches. Listed under Later.

## Principle

**One source per concept, one loader per data set, actions flow to Plan, and the Mentor reads everyone's output.** It is the pattern the Top 10 and fit rules already follow (`lib/domain/topTen.ts`, `lib/agents/topTen.ts`, `lib/domain/fitRules.ts`).

## Not Doing

- No new services, no new agents, no autonomous sending or applying.
- No rewrite of pages; each change swaps a local rule for the shared one.
- Counts may change when two rules become one. Each PR says which numbers move and why.

## Order by value (supersedes the phase list below where they differ)

1. **Matching you can trust** (PR 1):
   - `levelFit` from your career stage, with unknown level handled as above.
   - `payVsTarget`.
   - Fit rules and the agency flag on every job list.
   - One "Your targets" strip (stage, years limit, pay target, roles, rules) on Apply and Market, so every list says what it was filtered by.
2. **Market insight that agrees with itself** (PR 2):
   - The reachable-market funnel.
   - One skill-gap source (`gapsFor`).
   - One role-strength score, where `roleOutlook`, `marketDecide` and `itPositioning` give three today.
   - `loadCareerContext`, so every agent and the MCP tools read the same windows.
3. **From insight to action** (PR 3):
   - Referrals (`Contact.company`).
   - Interview → prep block.
   - Add to Plan on Mentor actions and follow-ups.
   - One day agenda.
   - The Mentor reads the memo, research and rejections and writes one synthesis.
4. **Later, not in this work:** outcomes → ranking (when replies exist), employer news on the News tab, system health and rosters, run lineage, the declarative evening pipeline, time-label helpers.

## Phases as first drafted (one PR each, in order; each builds on the last)

### Phase 1: One truth per concept (pure `lib/domain`, no migration)

| Concept | Today | One source | Used by |
|---|---|---|---|
| At your level | `levelPolicy`, `west.levelCut`, `careerAgent.wrongLevel`, `scoutFocus.levelFromYears`, `outcomes.levelOf` | `levelFit(posting)` in `levelPolicy.ts`; the old ones become thin wrappers | Scout, Top 10 (all 3 paths), Salt Lake, roleJobs, mentorMarket, itPositioning, northStar, funnel |
| Pay vs target | top of range in `reachesTarget`, midpoint elsewhere | `payVsTarget` in `searchProfile.ts` | same set |
| Skill gaps | 5 versions | `gapsFor(role?)` in `gapPlan.ts`: evidence = your ticked skills + resume + repos | Growth, Target Roles, Market, Top 10, northStar, gapCoach |
| Follow-up due | 3 rules | `careerPrep.followUpsDue` | brief, Jobs, Apply, Today |
| Meeting load / capacity | raw minutes in the brief | `schedule.meetingMinutes` | brief, Plan meter (`weekLoad`), dayBlocks |
| Agent roster, AI budget, health | 3 rosters, 4 budget figures, 4 health lists | `agents.ts`, `dailyAiLimit()`, `lib/systemHealth.ts` | Mission, Settings, Connectors, Usage, Data, live |
| Staffing agency, fit rules | Market and Top 10 only | `isStaffingAgency` + `judge` on every job list | Scout scoring, roleJobs, perfectFit, applyBrief, Top 10 queue and Good fits |

Old dead lists (`topFive`, `todaysPicks`) are deleted.

### Phase 2: Shared loaders

- **`loadCareerContext(ctx)`** (`lib/agents/careerContext.ts`): applications, pending kits, matches, Perfect fits, the latest market report, postings (`recentTech`), Top 10, Mentor insights, proof plan, weekly plan, memo, funnel findings, fit rules. One set of time windows.
- **Used by:** Mentor, Weekly Strategist, memo, careerMap, Analyst, the MCP tools, Apply and the night shift.
- **Calendar:** `calendarFor` becomes the only calendar reader, and tracked interviews merge into it. Brief, Calendar, Plan and the Calendar Agent then agree.

### Phase 3: Hand-offs between tabs

- **One day agenda** (`lib/domain/dayAgenda.ts`): tasks, interviews with a prep block, follow-ups due, the apply quota (Top 10 picks), people due and renewals, ranked by `comparePriority`. Today's focus, NowNext, the brief and Plan read it, so Today shows one "what to do" list instead of two.
- **Add to Plan everywhere,** via the shared `planTask`: Mentor insight actions, the proof project's next step, follow-ups, referrals and Projects' next steps.
- **Interview → prep:** when an application moves to interview, a dated prep block lands on Plan, and interview prep runs to that date.
- **Referrals:**
  - `Contact.company` (migration) replaces matching a company name in notes.
  - People shows "people at your Top 10 companies".
  - The Top 10 says "you know someone at X" and ranks those jobs higher.
- **Employer news:** Market research signals about a company reach its Top 10 job and the News tab ("your target employers").
- **Outcomes → ranking:** reply and rejection rates by level, source and resume (funnel findings) become a Top 10 and Scout term, so real results reshape what you're shown.
- **Ask** also indexes the proof plan, skill gaps and the Top 10.

### Phase 4: The Mentor and orchestration

- **The Mentor reads everyone's output** through the career context: memo, research, Career Map, weekly plan and funnel findings. The Strategist reads the Mentor. One evening "synthesis" note joins them, and the separate takeaways the memo and Mentor write today are not repeated.
- **A declarative evening pipeline:** `cron.ts`'s if-chain becomes a step list (task, cadence, after, run) that Mission can show.
- **Lineage** (migration):
  - Approvals record the agent and run that made them.
  - Runs record what they produced, with a link: "Scout added 40 → Market".
  - Mission shows results, not just runs.
- **MCP:** `mentor_insights` and `positioning_memo` tools are added, and every tool uses the shared loaders.

## Decisions (Tyler's)

- **Level follows the seniority you target** (`settings.careerStage`: entry, early, mid or senior; unset reads as early). Today only the Resume Coach reads it. `levelFit(posting, stage, maxYears)` makes it the one rule for every list, ranking and piece of mentoring: a job beyond your stage is not recommended and not mentored on.
- **Pay vs target:** the top of the range reaches it ($80k–$105k reaches the pay target).
- **Shipping:** one PR per phase, in order, the first stacked on PR 289.

### What "beyond your stage" means (Claude's call, for Tyler to correct)

| Stage you target | Within | Beyond (left out) |
|---|---|---|
| Entry | intern-to-junior titles, associate, I; up to 1 year asked | II and up, mid-level, senior and above; 2+ years |
| Early (default) | junior, associate, I, II; no level in the title | "Mid-level" or III in the title; senior, staff, lead, principal, manager; more years than your limit (`careerMaxYears`, 3) |
| Mid | the above plus mid-level and III; up to 5 years | senior and above; 6+ years |
| Senior | everything but staff, principal and manager unless years fit | none by level |

- When a posting states years, the years decide (within your limit is within), unless the title says senior or above.
- A posting with no level and no years is kept and tagged "check the years asked", except when its pay bottom is far above a junior range (1.5× your target): then it is beyond.
- The stage is set on Resumes today. Phase 1 also shows it on Apply's rules card and Setup, so it can be changed where its effect is seen.

## Testing

- **Each phase:** golden cases first, showing the old rules disagreeing on the same posting and the new one answering once.
- **Hardening tests** pin each "one source" rule: no page imports the old rule.
- **Per PR:** `npm run check` and build. Browser checks on the Vercel preview per branch, since the local preview runs the shared checkout.

## Execution

Subagent-driven, per phase:
1. `writing-plans`.
2. For each task, a fresh implementer agent, then a reviewer agent.
3. A whole-branch review.
4. A PR.

Migrations (Phase 3 `Contact.company`, Phase 4 lineage) are files only; Tyler applies them.
