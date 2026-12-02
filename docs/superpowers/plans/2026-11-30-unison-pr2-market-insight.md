# Atlas in unison, PR 2: Market insight that agrees with itself — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every market number Tyler sees is computed from the same inputs: one answer to "what skills do you have", one loader for career data, one role-strength score, a posting's years carried on its match, and a "Your reachable market" funnel that shows where jobs drop out for his targets.

**Architecture:**
- **Pure rules in `lib/domain`:** `mySkills.ts`, `reachFunnel.ts`.
- **One loader in `lib/agents/careerContext.ts`** that every agent, page and MCP tool reads career data through, with one set of time windows.
- **No rewrite of the gap or role formulas.** They keep their maths and take the shared inputs.

**Tech Stack:** Next.js 16, TypeScript strict, zod, Vitest. No migration, no new dependency.

**Spec:** `docs/superpowers/specs/2026-11-30-atlas-in-unison-design.md` (sections "Value check" and "Order by value" item 2).

## Global Constraints

- Branch `atlas/unison-2`, stacked on `atlas/unison` (PR 291). Never push to main.
- `lib/domain` stays pure (no I/O). Pages and actions go through `getContext()`. No migration: a posting's years ride in the existing `fitFacts` JSON.
- Level, pay and fit rules are settled in PR 291: use `levelFit` / `levelCut` (`lib/domain/levelPolicy.ts`, `west.ts`), `topReaches` (`lib/domain/payRule.ts`), `judge` (`lib/domain/fitRules.ts`). Never add another.
- "Skills you have" means: ticked in Settings (`settings.careerSkills`), or named in a resume, or shown by a GitHub repo. This is the evidence `skillEvidence` (`lib/domain/portfolio.ts`) already builds for the Gap Coach.
- When resumes or repos cannot be read, fall back to the ticked skills and never throw.
- Time windows, in one place:
  - matches: 45 days
  - postings: 35 days
  - active postings: 7 days
  - applications: all
- The funnel's steps, in this order: all active postings → at your stage → in your target roles → pass your fit rules → reach your pay target. Postings that state no pay are counted on their own line and never counted as failing the pay step.
- Numbers on screen may move when two inputs become one. Every task's report lists which numbers move and why.
- Run `npm run check` before each commit. Commit messages end with a blank line and `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- This worktree refuses compound git shell commands: run `git add` and `git commit` as separate plain commands.

## Review Focus

1. **Older matches have no years in `fitFacts`** (the field is missing, not null). They must not be labeled "Level not stated" or ranked lower; only a match whose posting was read and stated none (`years: null`) is. Test in Task 1.
2. **No resumes and no repos** (a new account, or a read failure): "skills you have" equals the ticked skills, and nothing throws. Test in Task 2.
3. **A skill named with different casing** ("typescript" on a resume, "TypeScript" ticked) is one skill. Test in Task 2.
4. **A funnel step that removes everything** (no target roles set, or a rule hiding every job): later steps show 0 without dividing by zero, and the card says which step emptied it. Test in Task 3.
5. **A loader read that fails** (one store call rejects): the loader returns the rest with that part empty, as today's `.catch(() => [])` calls do. Test in Task 4.

---

### Task 1: A posting's years ride on its match

**Files:**
- Modify: `lib/domain/fitRules.ts` (`FitFacts`), `lib/agents/career.ts` (`matchRow`), `lib/domain/topTen.ts` (Good-fit path, `matchFromPosting`), `lib/domain/scoutFocus.ts` (only if `kitScore` needs the years)
- Test: `test/matchYears.test.ts`

**Interfaces:**
- Produces:
  - `FitFacts` gains `years?: number | null`:
    - a number: the years the posting asks for.
    - `null`: the posting was read and states none.
    - missing: not known (older rows, title-only reads).
  - `matchRow` sets `years` from `c.yearsMin ?? yearsAsked(c.text)` when the candidate has text or `yearsMin`. It leaves `years` out when it has neither.
  - `matchFromPosting` copies the posting's `yearsMin` into `fitFacts.years`. A `TechPosting.yearsMin` of `null` means read with none stated only when the posting has skills; otherwise leave it out.

- [ ] **Step 1: Write failing tests** in `test/matchYears.test.ts`:
  - **Stored years.** A match row built from a candidate whose text says "3+ years of experience" has `fitFacts.years === 3`; one with text and no years has `fitFacts.years === null`; one with empty text and no `yearsMin` has no `years` key.
  - **Top 10, Good-fit path.** With `E` (stage early, limit 3):
    - A Good fit with `fitFacts.years: 5` is not in `jobs` (above your level).
    - One with `years: 2` is in, with `why` containing "asks for 2 years".
    - One with `years: null` and a plain title is in, 10 points under the same job with `years: 2` minus that job's +10 years term (so exactly 20 apart), with `why` containing "level not stated".
    - One with no `years` key scores as today and has no "level not stated".
  - `judge()` ignores `years`: tags and `hidden` are identical with and without it.
- [ ] **Step 2: Run** `npx vitest run test/matchYears.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Good-fit path calls `levelFit({ title, yearsMin: facts.years ?? null }, prefs)` and passes `checkYears = facts.years === null` to `jobTerms`. `detect` itself does not set `years`.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Matches carry the years their posting asks for, so Good fits are judged like every other job".

### Task 2: One answer to "what skills do you have"

**Files:**
- Create: `lib/domain/mySkills.ts`, `lib/agents/mySkills.ts`
- Modify: every market-insight reader of `settings.careerSkills ?? []`:
  - `app/(app)/(career)/career/market/page.tsx`
  - `app/(app)/(career)/career/roles/page.tsx`
  - `app/(app)/(career)/career/map/page.tsx`
  - `app/(app)/(career)/career/resumes/page.tsx`
  - `app/(app)/growth/page.tsx`
  - `components/ApprovalQueue.tsx`
  - `lib/agents/analyst.ts`, `positioningMemo.ts`, `mentor.ts`, `career.ts` (the `portfolioProject` line), `careerMap.ts`, `resumeCoach.ts`, `companyResearch.ts`, `briefResearch.ts`
- Do not change: `lib/agents/pitch.ts`, `interviewPrep.ts`, `lib/domain/extensionForm.ts`, `app/actions/career.ts`, `lib/mcp/showcase.ts`. These use the ticked list as material or as the setting itself.
- Test: `test/mySkills.test.ts`

**Interfaces:**
- Produces:
  - `skillsYouHave(evidence: ReadonlyMap<string, SkillEvidence>): string[]` in `lib/domain/mySkills.ts`: the display names of every skill with any evidence, one per skill whatever the casing, sorted A to Z.
  - `interface MySkills { have: string[]; evidence: Map<string, SkillEvidence>; ticked: string[] }`
  - `loadMySkills(ctx: Pick<Context, "store" | "settings">): Promise<MySkills>` in `lib/agents/mySkills.ts`: reads resumes (`store.knowledge.bySource("resume", 200)`) and repos (`store.portfolio.list()`), builds `skillEvidence(repos, resumeSkills, ticked)`, and returns `have = skillsYouHave(evidence)`. Each read falls back to empty on failure.
- Consumes: `skillEvidence`, `SkillEvidence` (`lib/domain/portfolio.ts`), `extractSkills` (`lib/domain/skills.ts`).

- [ ] **Step 1: Write failing tests** in `test/mySkills.test.ts`:
  - `skillsYouHave(skillEvidence([{ name: "atlas", skills: ["Docker"], pushedAt: "2026-11-20" }], ["typescript"], ["TypeScript", "Python"]))` equals `["Docker", "Python", "TypeScript"]`.
  - `skillsYouHave(skillEvidence([], [], []))` equals `[]`.
  - `loadMySkills` on a memory store with no resumes and no repos returns `have` equal to the ticked skills.
  - `loadMySkills` on a store whose `knowledge.bySource` rejects still returns the ticked skills.
  - **One source (hardening).** None of the files listed under "Modify" contains `careerSkills ?? []`, and each contains `loadMySkills(` or receives `mySkills` / `have` from a caller that does.
  - **Agreement.** For one fixture (a resume naming Kubernetes, not ticked), the Growth gap list (`skillGaps(skillDemand(matches, roles, have))`) and the market report's gaps (`marketReport(postings, roles, have, …)`) both leave Kubernetes out when given `have` from `skillsYouHave`, and both include it when given only the ticked list.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Each page or agent calls `loadMySkills(ctx)` once and passes `have` down where it passed `settings.careerSkills ?? []`. `lib/agents/analyst.ts` already builds the same evidence for `roleOutlook`: build it once through `loadMySkills` and use it for both.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0. Report which on-screen numbers move: coverage percentages rise and gap lists shrink wherever a skill is on a resume or repo but not ticked.
- [ ] **Step 5: Commit** "Skills you have: one answer (ticked, resume or repo) for every gap, coverage and odds figure".

### Task 3: "Your reachable market" funnel

**Files:**
- Create: `lib/domain/reachFunnel.ts`, `components/ReachFunnel.tsx`
- Modify: `app/(app)/(career)/career/market/page.tsx` (render the card right under `<YourTargets />`, on the main Market views), `lib/domain/mentor.ts` (one observation)
- Test: `test/reachFunnel.test.ts`

**Interfaces:**
- Consumes: `levelCut` (`lib/domain/west.ts`), `roleFor` (`lib/domain/careerAgent.ts`), `judge` (`lib/domain/fitRules.ts`), `topReaches` (`lib/domain/payRule.ts`), `STAGE_LABEL`, `CareerStage`.
- Produces:
  - `interface FunnelStep { id: "all" | "stage" | "roles" | "rules" | "pay"; label: string; left: number; removed: number; why: string | null }`
  - `interface ReachFunnel { steps: FunnelStep[]; noPayStated: number; biggest: FunnelStep["id"] | null; emptiedAt: FunnelStep["id"] | null }`
  - `reachFunnel(input: { postings: readonly TechPosting[]; today: LocalDate; stage: CareerStage; maxYears: number; target: number; roles: readonly TargetRole[]; rules: FitRulesT }): ReachFunnel`
  - `FUNNEL_DAYS = 7`
  - Mentor observation id `"market:funnel"`.

- [ ] **Step 1: Write failing tests** in `test/reachFunnel.test.ts`. Use ten postings seen this week: 4 senior titles, 6 at level. Of those 6, 4 are in a target role; of those 4, 1 names Salesforce (Never); of the remaining 3, one pays $80k–$105k, one $70k–$90k, one states no pay. At the pay target:
  - `steps.map((s) => [s.id, s.left, s.removed])` equals `[["all", 10, 0], ["stage", 6, 4], ["roles", 4, 2], ["rules", 3, 1], ["pay", 1, 1]]`, and `noPayStated === 1`.
  - `steps[1].why` is `"4 senior or above"`. The why is the most common cut reason with its count, drawn from `levelCut`'s reasons: senior, years, pay, intern.
  - `steps[3].why` is `"1 by CRM: Salesforce (Never)"`.
  - `biggest === "stage"`.
  - Postings last seen more than 7 days ago are not counted in `all`.
  - With `roles: []`: `steps[2].left === 0`, `emptiedAt === "roles"`, later steps are 0, and nothing throws.
  - With `target: 0`: the pay step has `removed: 0` and a `why` saying no pay target is set.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Card.** One row per step, each with its count, a bar proportional to `left / steps[0].left` (plain divs, token colors, no chart library), the removed count and its reason.
  - **Card footer.** "N more state no pay", and "Your biggest filter: {label}" with a link to where that setting is changed: the Your targets strip for stage, `/career/roles` for roles, `#fit-rules` on Apply for rules.
  - **Semantics.** An `<ol>` with text for every number, so it reads without the bars.
  - **Mentor.** When one step removes 70% or more of what reached it and that step is `rules` or `roles`, add an observation: area `targeting`, severity 45, fact "Your {label} leave {left} of {before} jobs at your stage this week.", action pointing at that setting.
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: both exit 0.
- [ ] **Step 5: Commit** "Market: Your reachable market, where jobs drop out for your stage, roles, rules and pay".

### Task 4: One loader for career data

**Files:**
- Create: `lib/agents/careerContext.ts`
- Modify: `lib/agents/topTen.ts` (`loadTopTen` builds from it), `lib/agents/positioningMemo.ts`, `lib/agents/mentor.ts` (`mentorInput`), `lib/agents/weeklyStrategist.ts` (`loadWeekSnapshot`), `lib/mcp/tools.ts` (`apply_queue`, `market`), `app/(app)/(career)/career/page.tsx`
- Test: `test/careerContext.test.ts`

**Interfaces:**
- Consumes: `loadMySkills` (Task 2), `recentTech` (`lib/marketData.ts`), `decideRows`, `careerPrefs`, `payPrefs`, `stageOf`, `fitRulesOf`.
- Produces:
  - `CAREER_WINDOWS = { matches: 45, postings: 35, active: 7 } as const`
  - `interface CareerContext { today: LocalDate; kits: Approval[]; matches: JobMatch[]; perfect: JobMatch[]; postings: TechPosting[]; report: MarketReportRow | null; applications: Application[]; roles: TargetRole[]; pay: PayPrefs; stage: CareerStage; rules: FitRulesT; mySkills: MySkills; decided: DecideRow[]; gaps: MarketGap[] }`. Use the store's own type for the report row.
  - `loadCareerContext(ctx: Pick<Context, "mode" | "userId" | "store" | "settings" | "today">): Promise<CareerContext>`
  - `matchesSince(c: CareerContext, days: number): JobMatch[]` and `postingsSince(c: CareerContext, days: number): TechPosting[]`: narrower windows are filtered from the loaded set, never queried again.

- [ ] **Step 1: Write failing tests** in `test/careerContext.test.ts`:
  - On a seeded memory store, `loadCareerContext` returns matches shown in the last 45 days and none older, and postings from the last 35 days.
  - `matchesSince(c, 14)` equals `c.matches` filtered to `shownOn >= today − 14`.
  - When `store.market.latestReport` rejects, `report === null`, `decided` is `[]`, and the rest is loaded.
  - `loadTopTen(ctx)` gives the same `jobs` (ids and order) as `topTen` called with the fields of `loadCareerContext(ctx)`.
  - **One loader (hardening).** `lib/agents/topTen.ts`, `positioningMemo.ts`, `mentor.ts` and `lib/mcp/tools.ts` each contain `loadCareerContext(`. None of the four contains `jobMatches.since(` or `market.latestReport(`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Mentor.** Its 14-day matches come from `matchesSince(c, 14)`. Its extra reads (resumes, contacts, prior insights, role profiles) stay where they are.
  - **MCP `apply_queue`.** Passes Perfect fits now, since it reads the same context.
  - **Loader accepts an already-loaded context.** `loadTopTen(ctx, c?)` takes an optional context so a page that already loaded one does not load twice.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0. Report any window that changed for a consumer (for example the MCP queue read 60 days of matches, and now reads 45).
- [ ] **Step 5: Commit** "Career context: one loader and one set of windows for every agent, page and MCP tool".

### Task 5: One role-strength score on Target Roles and Market

**Files:**
- Modify: `app/(app)/(career)/career/roles/page.tsx` and the component that renders a role card there, `lib/domain/marketDecide.ts` (export a label helper only if one is missing)
- Test: `test/roleStrength.test.ts`

**Interfaces:**
- Consumes: `loadCareerContext` (`c.decided`), `DecideRow`, `VERDICT_LABEL`, `fitRank` (`lib/domain/itPositioning.ts`).
- Produces: `roleStrengthLine(row: DecideRow | undefined, position: number | null): string | null` in `lib/domain/marketDecide.ts`. It returns "Market strength 78 of 100 · Prioritize · 1st best fit"; `null` when the row is missing; and "Too little data" in place of the score and rank when the verdict is `thin`.

- [ ] **Step 1: Write failing tests** in `test/roleStrength.test.ts`:
  - `roleStrengthLine(row({ score: 78, verdict: "prioritize" }), 1) === "Market strength 78 of 100 · Prioritize · 1st best fit"`.
  - A thin row gives `"Market strength: too little data"`.
  - `roleStrengthLine(undefined, null) === null`.
  - The Target Roles page source contains `roleStrengthLine(` and `loadCareerContext(`.
  - For one fixture, the score shown for a role on Target Roles equals the `score` Market's Decide table and the Top 10 use for that role (the same `decideRows` output).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each target role's card shows the line, with a link to `/career/market`.
  - If the card shows another 0-to-100 score today (the Analyst's outlook score), relabel it by what it measures, "Qualification and demand (Analyst)", and place it under the market strength line, so one number is clearly the strength.
  - Do not change `roleOutlook`'s maths or the order proposal.
  - If the page shows no other score, say so in the report.
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: both exit 0.
- [ ] **Step 5: Commit** "Target Roles shows the same market strength score as Market and the Top 10".
