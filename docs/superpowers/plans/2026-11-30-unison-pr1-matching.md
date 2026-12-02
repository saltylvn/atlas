# Atlas in unison, PR 1: Matching you can trust — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One level rule (driven by the career stage Tyler targets), one pay rule, and his fit rules and the staffing-agency flag on every job list, with a "Your targets" strip saying what each list was filtered by.

**Architecture:**
- `lib/domain/levelPolicy.ts` gains `levelFit`, the only place a posting's level is judged.
- Every older rule (`levelVerdict`, `aboveLevel`, `west.levelCut`, `careerAgent.wrongLevel`, `scoutFocus.levelFromYears`, `outcomes.levelOf`) becomes a thin wrapper over it or over the same title helpers.
- `lib/domain/searchProfile.ts` gains the one pay rule.
- All pure, with tests; pages only pass settings through.

**Tech Stack:** Next.js 16, TypeScript strict, zod, Vitest. No migration, no new dependency.

**Spec:** `docs/superpowers/specs/2026-11-30-atlas-in-unison-design.md` (sections "Value check", "Order by value" item 1, "Decisions", "What beyond your stage means").

## Global Constraints

- Branch `atlas/unison`, stacked on `career/apply-top10` (PR 289). Never push to main.
- `lib/domain` stays pure (no I/O). Pages and actions go through `getContext()`; actions are zod-validated and return `ActionResult`.
- Career stage: `settings.careerStage`, `"entry" | "early" | "mid" | "senior"`, unset reads as `"early"`. Years limit: `settings.careerMaxYears` (default 3).
- Years limit by stage:
  - entry: 1
  - early: `maxYears`
  - mid: `max(maxYears, 5)`
  - senior: none
- Pay reaches target when the **top** of the range ≥ target. Variable pay never counts.
- "Pays above your level": the **bottom** of the range ≥ 1.5 × target (`SENIOR_PAY_FACTOR`). Applies only when the posting states no level and no years.
- A posting with no level and no years is kept (`fit: "check"`), ranked under known fits (−10 in the Top 10), and labeled "Level not stated".
- Nothing is dismissed or deleted by these rules. `lib/levelSweep.ts`'s existing dismissal is left as it is.
- Tyler's stage is `early` with a limit of 3. For that input, the only allowed behavior changes are those the tests in this plan pin. Every other existing test must pass unchanged, or the task's report names the test and why its expectation moved.
- Run `npm run check` before each commit. Commits end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- This worktree refuses compound git shell commands: run `git add`, `git commit` and `git push` as separate plain commands.

## Review Focus

1. **"Mid-level" in a title** ("Mid-Level Software Engineer") is matched by no regex today (`MID_LEVEL` covers only II / 2 / L2). At stage early it must be `above`. Test in Task 1.
2. **Project and program managers** are not people managers ("AI Project Manager" is a target role). `levelFit` must not mark them above. Test in Task 1.
3. **A junior title asking for 5 years** is above (years win over an early title), at every stage but senior. Test in Task 1.
4. **A posting with seniority "junior" set from its years** (`techMarket.levelFrom`) and a plain title must be `target`, not `check`. Test in Task 2.
5. **`target` of 0** (no pay target set) turns both pay rules off and must not throw or mark anything. Test in Task 3.

---

### Task 1: `levelFit`, the one level rule

**Files:**
- Modify: `lib/domain/levelPolicy.ts`, `lib/domain/resumeCoach.ts` (re-export the stage names from levelPolicy; no behavior change)
- Test: `test/levelFit.test.ts`

**Interfaces:**
- Produces, all in `lib/domain/levelPolicy.ts`:
  - `CAREER_STAGES`, `type CareerStage`, `STAGE_LABEL`, `stageOf(s)`. Moved here from `resumeCoach.ts`, which re-exports them so its importers keep working.
  - `type LevelFit = "target" | "check" | "above" | "below"`, and `FIT_LABEL` gains `below: "Below your level"`.
  - `interface LevelPosting { title: string; text?: string; seniority?: string | null; yearsMin?: number | null; payMin?: number | null; payMax?: number | null }`
  - `interface LevelPrefs { stage: CareerStage; maxYears: number; target: number }`
  - `levelPrefsOf(s: Settings): LevelPrefs`: stage from `stageOf`, maxYears from `maxYearsOf`, target from `payPrefs(s).targetSalary`. If importing `searchProfile` would make a cycle, take `target` as a second argument instead and say so in the report.
  - `stageYears(stage: CareerStage, maxYears: number): number | null`
  - `levelFit(p: LevelPosting, prefs: LevelPrefs): LevelVerdict`
  - `levelRule(maxYears, stage = "early")`: the one-sentence rule, worded per stage.

- [ ] **Step 1: Write failing tests** in `test/levelFit.test.ts`. `E = { stage: "early", maxYears: 3, target: 100_000 }`:
  - `levelFit({ title: "Senior Software Engineer" }, E).fit === "above"`. The same for "Staff Engineer", "Engineering Manager" and "Software Engineer III".
  - `levelFit({ title: "AI Project Manager" }, E).fit !== "above"`.
  - `levelFit({ title: "Mid-Level Software Engineer" }, E).fit === "above"`, and `=== "target"` with `stage: "mid"`.
  - `levelFit({ title: "Software Engineer II" }, E).fit === "target"`, and `=== "above"` with `stage: "entry"`.
  - `levelFit({ title: "Junior Engineer", yearsMin: 5 }, E).fit === "above"`, with `years === 5`.
  - `levelFit({ title: "Software Engineer", yearsMin: 3 }, E).fit === "target"`; with `yearsMin: 4`, `"above"`; with `stage: "mid"` and `yearsMin: 5`, `"target"`; with `stage: "entry"` and `yearsMin: 2`, `"above"`.
  - `levelFit({ title: "Software Engineer", text: "Requires 6+ years of experience" }, E).fit === "above"` (years read from text).
  - `levelFit({ title: "Software Engineer", seniority: "senior" }, E).fit === "above"`. The same for `"staff+"` and `"manager"`.
  - `levelFit({ title: "Software Engineer" }, E)` gives `fit: "check"` and `why` containing "Level not stated".
  - `levelFit({ title: "Solutions Architect", payMin: 150_000, payMax: 200_000 }, E).fit === "above"`. With `payMin: 140_000` it is `"check"`. With `target: 0` it is `"check"`.
  - `levelFit({ title: "Software Engineering Intern" }, E).fit === "below"`, and `"target"` with `stage: "entry"`.
  - `levelFit({ title: "Senior Software Engineer" }, { ...E, stage: "senior" }).fit === "target"`, and "Staff Engineer" at stage senior is `"above"`.
  - `stageYears("entry", 3) === 1`, `stageYears("early", 3) === 3`, `stageYears("mid", 3) === 5`, `stageYears("senior", 3) === null`.
- [ ] **Step 2: Run** `npx vitest run test/levelFit.test.ts`. Expected: FAIL (levelFit is not exported).
- [ ] **Step 3: Implement.** Order of checks in `levelFit`:
  1. Years = `yearsAsked(text)` ?? `yearsMin` ?? null.
  2. Staff, principal, lead, director or people-manager title (`tooSeniorTitle`), or seniority `staff+` / `manager` → above, at every stage.
  3. Senior title (`isSenior`) or seniority `senior` → above unless stage is senior.
  4. `titleLevel` "upper" (III and up) → above at entry and early.
  5. A "mid-level" / "mid level" / "intermediate" word in the title → above at entry and early.
  6. `titleLevel` "mid" (II) → above at entry.
  7. Intern title or seniority `intern` → below unless stage is entry.
  8. Years stated → above when over `stageYears`, else target.
  9. Early title, or seniority `junior` → target.
  10. `titleLevel` "mid", or seniority `mid` → target.
  11. No level and no years: pay bottom ≥ 1.5 × target (target > 0) → above, with `why` "pays far above a role at your level". Otherwise check, with `why` starting "Level not stated".

  Rewrite the file's header comment to say the rule follows the career stage. Keep `levelVerdict` and `aboveLevel` for now; Task 2 rewires them.
- [ ] **Step 4: Run** the test file. Expected: PASS. Run `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Level: one rule, levelFit, that follows the career stage you target".

### Task 2: Every level check goes through `levelFit`

**Files:**
- Modify:
  - `lib/domain/levelPolicy.ts` (`levelVerdict`, `aboveLevel`)
  - `lib/domain/west.ts` (`levelCut`)
  - `lib/domain/scoutFocus.ts` (`levelFromYears`, `seniorByYears`, `queueLevels`, `kitScore`)
  - `lib/domain/outcomes.ts` (`levelOf`)
  - `lib/domain/careerAgent.ts` (`candidates` and the other `aboveLevel` / `wrongLevel` call sites)
  - Their callers: `lib/domain/topTen.ts`, `saltLake.ts`, `roleJobs.ts`, `mentorMarket.ts`, `itPositioning.ts`, `northStarProgress.ts`, `mentor.ts`, `lib/levelSweep.ts`, `lib/mcp/tools.ts`, `lib/agents/topTen.ts`, `lib/agents/mentor.ts`, `lib/agents/weeklyStrategist.ts`, `lib/agents/pitch.ts`, `components/ApprovalQueue.tsx`, `app/(app)/(career)/career/page.tsx`, `app/(app)/(career)/career/market/page.tsx`
- Test: `test/levelUnison.test.ts`

**Interfaces:**
- Consumes: `levelFit`, `LevelPrefs`, `levelPrefsOf`, `CareerStage` (Task 1).
- Produces:
  - `levelVerdict(title, text, maxYears?, yearsKnown?, stage: CareerStage = "early")` and `aboveLevel(…same…)`: call `levelFit` with `target: 0`.
  - `levelCut(p, maxYears, target = 0, stage: CareerStage = "early"): LevelCut`. It calls `levelFit` and maps above → `"senior"`, `"years"` or `"pay"` by the verdict's reason, and below → `"intern"`. `LevelCut` keeps its five values.
  - `TopTenInput` gains `stage: CareerStage`, and `MentorInput` gains `stage?: CareerStage`. Each caller passes `stageOf(settings)`.
  - `outcomes.levelOf` keeps its return type but takes its senior test from `isSenior || tooSeniorTitle` in careerAgent (it has its own regex today).

- [ ] **Step 1: Write failing tests** in `test/levelUnison.test.ts`:
  - **One answer.** For each of these postings, `levelCut(p, 3, 100_000)`, `aboveLevel(p.title, "", 3, p.yearsMin)` and `levelFit(p, E)` agree on above vs not above:
    - `{ title: "Software Engineer", seniority: "unstated", yearsMin: 4 }`
    - `{ title: "Mid-Level Software Engineer", seniority: "unstated", yearsMin: null }`
    - `{ title: "Software Engineer", seniority: "junior", yearsMin: 2 }`
    - `{ title: "Solutions Architect", seniority: "unstated", yearsMin: null, payMin: 160_000, payMax: 200_000 }`
  - **The 4-year case.** `seniorByYears("Software Engineer", "4+ years of experience")` is `true` at stage early, where 4 is over the limit of 3. Today it is false: 5 or more.
  - **Seniority from years.** `levelCut({ seniority: "junior", yearsMin: null, payMin: null, payMax: null, title: "Software Engineer" }, 3, 100_000) === "ok"`.
  - **Stage reaches the Top 10.** With `stage: "mid"` a "Mid-Level Software Engineer" Market posting is in `topTen(...).jobs`; with `stage: "early"` it is not.
  - **One source (hardening).** Read the source files:
    - `lib/domain/west.ts` and `lib/domain/scoutFocus.ts` contain `levelFit(`.
    - `lib/domain/outcomes.ts` does not contain `/\b(senior|sr`.
    - No file under `lib/domain` except `careerAgent.ts` defines a regex containing `senior|sr`.
- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `levelCut` needs the title: widen its `Pick` to include `title`. Every `TechPosting` caller already has it.
  - In `topTen.ts` all three paths call `levelFit` with the posting's own fields:
    - Queue: title, kit detail as text.
    - Good fit: title.
    - Market: title, seniority, yearsMin, pay.
  - A `check` verdict adds `why` "level not stated" and −10 to the score.
  - Pass `stage` from settings at every call site that passes `maxYears`.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0. In the report, list every pre-existing test whose expectation you changed, with the old and new value and why.
- [ ] **Step 5: Commit** "Level: every list, ranking and agent uses levelFit and your career stage".

### Task 3: One pay rule

**Files:**
- Modify: `lib/domain/searchProfile.ts`, `lib/domain/careerAgent.ts` (`reachesTarget`, `paysLikeSenior`), `lib/domain/west.ts` (the `atTarget` line near 191, and remove `PAY_ABOVE_LEVEL`), `lib/domain/mentorMarket.ts` (near 99), `lib/domain/itPositioning.ts` (near 65)
- Test: `test/payRule.test.ts`

**Interfaces:**
- Produces, in `lib/domain/searchProfile.ts`:
  - `topReaches(payMax: number | null | undefined, target: number): boolean`: true when `target > 0` and `payMax >= target`.
  - `paysAboveLevel(payMin: number | null | undefined, target: number): boolean`: true when `target > 0` and `payMin >= target * SENIOR_PAY_FACTOR`. Move `SENIOR_PAY_FACTOR` here and re-export it from careerAgent.
- Consumes: Task 1's `levelFit` switches to `paysAboveLevel`.

- [ ] **Step 1: Write failing tests** in `test/payRule.test.ts`:
  - `topReaches(105_000, 100_000) === true`, `topReaches(99_000, 100_000) === false`, `topReaches(null, 100_000) === false`, `topReaches(200_000, 0) === false`.
  - `paysAboveLevel(150_000, 100_000) === true`, `paysAboveLevel(149_000, 100_000) === false`, `paysAboveLevel(null, 100_000) === false`, `paysAboveLevel(500_000, 0) === false`.
  - A West job with pay $80k–$105k and the pay target has `atTarget === true` (midpoint $92.5k: false today).
  - `familyOdds` reach for one posting at $80k–$105k with the pay target is `1` (0 today).
  - Hardening: `lib/domain/west.ts`, `mentorMarket.ts` and `itPositioning.ts` each contain `topReaches(` and none contains `PAY_ABOVE_LEVEL`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Replace the three midpoint comparisons with `topReaches(p.payMax, target)`. Median pay figures stay midpoints: they are statistics, not the rule. `reachesTarget` keeps its variable-pay guard and calls `topReaches`. `paysLikeSenior` calls `paysAboveLevel`.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0. Report any pre-existing expectation that moved.
- [ ] **Step 5: Commit** "Pay: one rule, the top of the range reaches your target".

### Task 4: Fit rules and the agency flag on every job list

**Files:**
- Modify: `lib/domain/topTen.ts`, `lib/domain/roleJobs.ts`, `lib/domain/mentorMarket.ts`, `lib/domain/careerAgent.ts` (`scoreCandidate`), `components/RoleJobs.tsx`, their callers
- Test: `test/fitEverywhere.test.ts`

**Interfaces:**
- Consumes: `judge`, `FitRulesT`, `fitRulesOf` (`lib/domain/fitRules.ts`), `isStaffingAgency` (`lib/domain/staffing.ts`), `AGENCY_PENALTY` (`lib/domain/topTen.ts`), `FitTags`.
- Produces:
  - `roleJobs` input gains `rules?: FitRulesT`. Each job carries `fit?: FitJudgement` and `agency: boolean`. Jobs with `fit.hidden` are left out and counted in a new `hiddenByRules: number` on the result.
  - `broadMarket` options gain `rules?: FitRulesT`. Postings your rules hide are not counted in `atLevel` and are counted in a new `hiddenByRules`.
  - `scoreCandidate` subtracts `AGENCY_PENALTY` when `isStaffingAgency(c.company)`.

- [ ] **Step 1: Write failing tests** in `test/fitEverywhere.test.ts`:
  - **Top 10, every source.** A queued kit at "Robert Half" and a Good fit at "Robert Half" each score exactly 10 below the same job at "Acme". Today only Market postings are penalized.
  - **roleJobs.** With `DEFAULT_FIT_RULES`, a posting whose `fitFacts` names Salesforce is not in the role's jobs and `hiddenByRules === 1`; a HubSpot posting is in, with `fit.tags` set; an agency job has `agency: true`.
  - **broadMarket.** With rules, a Salesforce posting at your level is not in `atLevel`, and `hiddenByRules === 1`; without rules the count is unchanged.
  - **Scout.** `scoreCandidate` for a Robert Half candidate is exactly 10 lower than the same candidate at Acme.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `components/RoleJobs.tsx` shows `FitTags` and a grey "Staffing agency" pill on each job, and "N hidden by your rules" when `hiddenByRules > 0`.
  - The Mentor's market brief (`broadBrief`) says "N at your level were left out by your fit rules" when N > 0.
  - Pass `fitRulesOf(settings)` at each call site.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Fit rules and the agency flag reach every job list".

### Task 5: "Your targets" strip, and retire the five

**Files:**
- Create: `lib/domain/targets.ts`, `components/YourTargets.tsx`
- Modify: `app/(app)/(career)/career/page.tsx`, `app/(app)/(career)/career/market/page.tsx`, `lib/domain/scoutFocus.ts` (delete `topFive` and `TopPick` if nothing uses them), `test/scoutFocus.test.ts`, `test/levelPolicy.test.ts` (rewrite their `topFive` cases on `kitScore`)
- Test: `test/targets.test.ts`

**Interfaces:**
- Consumes: `levelPrefsOf`, `STAGE_LABEL`, `stageYears`, `fitRulesOf`, `FIT_LEVEL_LABEL`, `careerPrefs` (roles), `saveCareerStage` (`app/actions/resumes.ts`).
- Produces:
  - `targetsOf(settings: Settings, roles: readonly { name: string }[]): { stage: CareerStage; stageLabel: string; years: number | null; target: number; roles: string[]; rules: { never: string[]; must: string[]; prefer: number; avoid: number } }`
  - `<YourTargets t={…} />`: one compact card.
    - Text: "Early career · up to 3 years · the pay target · 4 roles · Never: Windows, Azure, Salesforce · Must have: Mac".
    - A select for the stage that saves with `saveCareerStage` (44px tap target, 16px text).
    - Links to Target Roles (`/career/roles`) and `#fit-rules`.

- [ ] **Step 1: Write failing tests** in `test/targets.test.ts`:
  - `targetsOf({}, [{ name: "Software Engineer" }])` gives `stage: "early"`, `stageLabel: "Early career"`, `years: 3`, `rules.never` equal to `["Windows", "Azure", "Salesforce"]` and `rules.must` equal to `["Mac"]`.
  - With `careerStage: "senior"`, `years === null`.
  - Page sources: `career/page.tsx` and `career/market/page.tsx` each contain `<YourTargets `.
  - `lib/domain/scoutFocus.ts` does not contain `export function topFive`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The strip sits right under the page header on Apply and on Market.
  - `saveCareerStage` must revalidate `/career` and `/career/market` (add those paths if it does not).
  - If evals or other code still import `topFive`, keep it and say so in the report rather than breaking them.
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: both exit 0.
- [ ] **Step 5: Commit** "Your targets: one strip on Apply and Market saying what each list is filtered by".
