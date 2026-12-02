# Fit rules and the Top 10 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Tyler set Must have / Prefer / Prefer to avoid / Never rules per OS, Cloud, CRM, Industry and Language, apply them everywhere Atlas proposes jobs, and replace "Apply to these 5 today" with a ranked Top 10 drawn from Good fits, the Apply Queue and Market, with market reasons and a Mentor note.

**Architecture:**
- **Pure core in `lib/domain`:**
  - `fitRules.ts`: catalog, `detect`, `judge`, rules schema.
  - `topTen.ts`: pool, dedupe, score.
- **Detection runs when a job is found,** and its facts are stored on `job_matches` and `tech_postings`. **Judging runs when a job is shown,** against `settings.fitRules`.
- **Every consumer calls the same two functions:** Apply, the night shift, the MCP `apply_queue` tool, the brief, Market, the memo and the Mentor.
- **The Mentor's existing morning model call** also writes the Top 10 notes.

**Tech Stack:** Next.js 16, TypeScript strict, zod, Vitest, Supabase (migration + RLS), Tailwind v4 tokens.

**Spec:** `docs/superpowers/specs/2026-11-30-fit-rules-and-top-ten-design.md`

## Global Constraints

- Pages and actions go through `getContext()`. Actions are zod-validated and return `ActionResult`. Saving rules calls `audit()`.
- `lib/domain` stays pure, with tests in `test/`. No I/O.
- Model calls go only via `lib/ai/model.ts`, gated by `takeAiCall`, with a rules fallback. AI output is display only.
- Migration file only. Tyler applies it, so no MCP `apply_migration` and no production writes. RLS is unchanged (columns only).
- Levels, exactly: `"must" | "prefer" | "avoid" | "never"`, labeled "Must have", "Prefer", "Prefer to avoid", "Never".
- Score adjustments: Prefer +10 per item named; Prefer to avoid −15 per item named; Market staffing agency −10.
- Must have: hides only when the area is listed and none of the must-haves are in it. Not listed → kept.
- Never: an item listed only `alongside` an allowed item counts as Prefer to avoid instead.
- Starting rules:
  - OS: Mac must, Windows never.
  - Cloud: AWS prefer, Google Cloud prefer, Azure never.
  - CRM: HubSpot prefer, Salesforce never.
  - Industry: Healthcare avoid.
  - Language: TypeScript prefer, Python prefer.
- Tag tones:
  - must and prefer: green ✓ (solid / outline)
  - avoid: amber ~
  - never: red ✕
  - no rule: grey
  - not listed: grey "not listed"
  - Every tag carries a symbol, never color alone.
- Mobile: 44px tap targets, 16px inputs. Check at 375px and 768px.
- Market pool: last seen within 7 days, `roleFor` matches a target role, `levelCut(...) === "ok"`.
- Good fits pool: last 14 days, not dismissed.

## Review Focus

1. **HubSpot named in a Salesforce-free posting must never trip a Salesforce rule.** Today `skills.ts` lists "hubspot" under Salesforce. Test in Task 1.
2. **"Windows" as an everyday word ("a window of time", "Windows laptop provided" in benefits) must not mark the OS.** Detect only OS phrases (Windows Server, Windows 10/11, Active Directory, PowerShell, .NET Framework, Intune). Test in Task 1.
3. **A job with no stored facts (made before this change)** must still get tags from its title, company and skills, labeled "not checked", and must not crash or be hidden by a Must have. Test in Task 2.
4. **The same job from Market and as a match** shows once, as the match. Same link, or same company and title, case-insensitive. Test in Task 5.
5. **A Mentor note that names another job's company, or a number not in the facts,** is dropped for that job only; the other notes stay. Test in Task 8.

---

### Task 1: Fit rules core (detect, judge, defaults)

**Files:**
- Create: `lib/domain/fitRules.ts`
- Test: `test/fitRules.test.ts`

**Interfaces:**
- Produces:
  - `type FitArea = "os" | "cloud" | "crm" | "industry" | "language"`
  - `type FitLevel = "must" | "prefer" | "avoid" | "never"`
  - `FIT_AREAS: readonly FitArea[]` and `FIT_AREA_LABEL: Record<FitArea, string>` ("Operating system", "Cloud", "CRM", "Industry", "Language")
  - `FIT_CATALOG: Record<FitArea, { name: string; terms: string[] }[]>`
  - `interface FitFacts { v: 1; areas: Record<FitArea, { name: string; alongside: boolean }[]> }`
  - `detect(title: string, text: string, company: string): FitFacts`
  - `FitRules = z.record(z.enum(FIT_AREAS), z.record(z.string(), z.enum(["must","prefer","avoid","never"])))` and `type FitRulesT`
  - `DEFAULT_FIT_RULES: FitRulesT`
  - `interface FitTag { area: FitArea; items: { name: string; tone: "must" | "prefer" | "avoid" | "never" | "none" }[]; listed: boolean; checked: boolean }`
  - `interface FitJudgement { hidden: boolean; reasons: string[]; adjust: number; tags: FitTag[] }`
  - `judge(facts: FitFacts | null, rules: FitRulesT, fallback?: { title: string; company: string; skills: string[] }): FitJudgement`
  - `INDUSTRY_BY_EMPLOYER: Record<string, string>` (lowercase company → industry)

- [ ] **Step 1: Write the failing tests** in `test/fitRules.test.ts`:
  - `detect("Integration Engineer","We use HubSpot and Zapier","Acme").areas.crm` equals `[{name:"HubSpot",alongside:false}]` (no Salesforce).
  - `detect("Cloud Engineer","Experience with AWS or Azure","Acme").areas.cloud` contains AWS and Azure, both `alongside: true`.
  - `detect("Engineer","Windows Server and Active Directory admin","Acme").areas.os[0].name === "Windows"`.
  - `detect("Engineer","flexible working window; laptop provided","Acme").areas.os` is `[]`.
  - `detect("Platform Engineer","","Intermountain Health").areas.industry[0].name === "Healthcare"`.
  - `detect("Engineer","patient records and clinical systems","Acme").areas.industry[0].name === "Healthcare"`.
  - `judge(detect("X","Salesforce Apex developer","Acme"), DEFAULT_FIT_RULES).hidden === true`, with a reason "CRM: Salesforce (Never)".
  - `judge(detect("X","AWS or Azure","Acme"), DEFAULT_FIT_RULES)`: `hidden === false`, `adjust === 10 - 15`.
  - Must have Mac with OS not listed: `hidden === false`, and the os tag has `listed === false`.
  - Must have Mac with "Windows 11 workstation", no Mac: `hidden === true`.
  - `judge(null, DEFAULT_FIT_RULES, {title:"Salesforce Developer",company:"Acme",skills:[]})`: `hidden === true`, and every tag has `checked === false`.
  - Every area appears in `tags`, in `FIT_AREAS` order.

- [ ] **Step 2: Run** `npx vitest run test/fitRules.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/domain/fitRules.ts`.**
  - Match terms as whole words, case-insensitive.
  - Language items come from `skills.ts` entries with `group === "Languages"`, each by its own terms.
  - **`alongside`:** the item's term sits within 40 characters of another item in the same area, joined by "or", "/" or ",".
  - **Industry:** `INDUSTRY_BY_EMPLOYER` first, seeded with the Utah seed's healthcare employers (Intermountain Health, University of Utah Health), then words:
    - Healthcare: patient, clinical, hospital, EHR, HIPAA
    - Finance: bank, lending, fintech
    - Government: clearance, federal
    - Education: students, K-12, university
  - **`judge` with `facts === null`:** run `detect(fallback.title, fallback.skills.join(" "), fallback.company)` and set `checked: false`.
  - Top-of-file comment: the why, and the Not Doing list from the spec.

- [ ] **Step 4: Run** `npx vitest run test/fitRules.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** "Fit rules: detect what a posting names, judge it against your rules".

### Task 2: Store facts when a job is found

**Files:**
- Create: `supabase/migrations/20261130120000_fit_facts.sql`
- Modify:
  - `lib/domain/types.ts` (JobMatch: `fitFacts?: FitFacts | null`)
  - `lib/domain/techMarket.ts` (TechPosting: `fitFacts?: FitFacts | null`)
  - `lib/agents/career.ts:397` (`matchRow`)
  - `lib/integrations/jobBoards.ts:205` and `lib/integrations/jobFeeds.ts:52`, where skills are extracted
  - The demo seed for job matches and postings (`lib/data/memory.ts` or the seed it reads)
- Test: `test/fitFacts.test.ts`

**Interfaces:**
- Consumes: `detect` (Task 1).
- Produces: `JobMatch.fitFacts` and `TechPosting.fitFacts`, filled for new rows; `null` or missing on old ones.

- [ ] **Step 1: Write the migration.**
  - `alter table public.job_matches add column if not exists fit_facts jsonb;`
  - The same for `public.tech_postings`.
  - Header comment: why, and "Safe to run more than once." No policy changes.
- [ ] **Step 2: Write the failing test.**
  - `matchRow` output (export it for the test, or test through the exported function that calls it) has `fitFacts.areas.crm` naming Salesforce, for a candidate whose text says "Salesforce".
  - The demo store's matches all have `fitFacts` set.
- [ ] **Step 3: Implement.**
  - Set `fitFacts: detect(c.title, c.text, c.company)` in `matchRow`.
  - Set the same where Market rows are normalized: the same text is passed to `extractSkills` there.
  - Store mapping is automatic: `recordToRow` / `rowToRecord` turns `fitFacts` into `fit_facts`. Confirm that, and that `mergeTech` keeps the new value when a posting is seen again.
  - Seed demo rows.
- [ ] **Step 4: Run** `npx vitest run test/fitFacts.test.ts`, then `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Fit rules: store what each posting names when it is found".

### Task 3: Rules in settings, the rules card, and tags

**Files:**
- Modify: `lib/domain/types.ts` (Settings: `fitRules?: FitRulesT`)
- Create:
  - `app/actions/fitRules.ts` (`saveFitRules`)
  - `components/client/FitRulesCard.tsx`
  - `components/FitTags.tsx`
- Modify: `lib/domain/fitRules.ts` (add `fitRulesOf(s: Settings): FitRulesT`, which falls back to `DEFAULT_FIT_RULES`)
- Test: `test/fitRulesSettings.test.ts`

**Interfaces:**
- Consumes: `FitRules`, `DEFAULT_FIT_RULES`, `FitTag`, `FIT_CATALOG` (Task 1).
- Produces:
  - `fitRulesOf(s: Settings): FitRulesT`
  - `saveFitRules(input: unknown): Promise<ActionResult>`
  - `<FitTags tags={FitTag[]} />`
  - `<FitRulesCard rules={FitRulesT} />`

- [ ] **Step 1: Failing tests.**
  - `fitRulesOf({})` deep-equals `DEFAULT_FIT_RULES`.
  - `fitRulesOf({fitRules:{cloud:{Azure:"avoid"}}}).cloud.Azure === "avoid"`.
  - `FitRules.safeParse({os:{Mac:"maybe"}}).success === false`.
  - An item name not in `FIT_CATALOG[area]` is rejected by the action's schema.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`saveFitRules`:** validate with `FitRules`, check item names against the catalog, `ctx.store.settings.update({ fitRules })`, `audit("fit-rules:save", …)`, then `revalidatePath("/career")`, `"/"` and `"/career/market"`.
  - **`FitRulesCard`:** one row per area, each item with a 4-option segmented control (radio group, min-h-11, labels "Must have", "Prefer", "Prefer to avoid", "Never"), an "Add" select of catalog items not yet set, and a remove button per item.
  - **`FitTags`:** one pill per area: `Pill` with the tone colors from Global Constraints and a ✓ / ~ / ✕ symbol. Languages show up to 3 items, then "+n" in a `<details>`.
- [ ] **Step 4: Run** the tests and `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Fit rules: set them on Apply, tags in one component".

### Task 4: Apply the rules where jobs are proposed

**Files:**
- Modify:
  - `app/(app)/(career)/career/page.tsx` (Good fits: judge each, hide `hidden`, add the "N hidden by your rules · Show" disclosure with reasons, `FitTags` on `MatchItem`, the rules card under Good fits)
  - The brief's job section: whichever function builds today's job list from `ctx.store.jobMatches.since(ctx.today)` at `lib/agents/career.ts:506`, and the page that renders it
  - `components/SaltLakeFirst.tsx` + `lib/domain/saltLake.ts` (tags; `never` jobs get a red pill, not removed)
- Create: `lib/domain/fitView.ts` with `applyFit<T>(items: T[], factsOf: (t: T) => FitFacts | null | undefined, fallbackOf: (t: T) => { title: string; company: string; skills: string[] }, rules: FitRulesT): { shown: (T & { fit: FitJudgement })[]; hidden: (T & { fit: FitJudgement })[] }`
- Test: `test/fitView.test.ts`

**Interfaces:**
- Consumes: `judge`, `fitRulesOf`, `FitTags`.
- Produces: `applyFit` (used by Tasks 5, 7, 8).

- [ ] **Step 1: Failing test.** For three matches (Salesforce, HubSpot, no facts with title "Platform Engineer"), `applyFit(..., DEFAULT_FIT_RULES)` gives shown = [HubSpot, Platform Engineer] and hidden = [Salesforce]. Order is kept.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** `applyFit`, and wire it into the three places above.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Fit rules: Good fits, the brief and Market use them".

### Task 5: Top 10 core

**Files:**
- Create: `lib/domain/topTen.ts`
- Modify: `lib/domain/scoutFocus.ts` (extract the per-kit scoring from `topFive` into exported `kitScore(k, m, today, perfect, maxYears): { score: number; why: string[] } | null` (null = above level), and keep `topFive` as a thin wrapper until Task 6 removes its callers)
- Test: `test/topTen.test.ts`

**Interfaces:**
- Consumes: `kitScore`, `applyFit`, `roleFor`, `levelCut`, `isStaffingAgency`, `DecideRow` (`lib/domain/marketDecide.ts`).
- Produces:
  - `TOP_TEN = 10`
  - `type TopSource = "queue" | "fit" | "market"`
  - `interface TopJob { id: string; source: TopSource; title: string; company: string; url: string; place: string | null; pay: string | null; level: string | null; years: number | null; postedAt: string | null; from: string; kitId: string | null; matchId: string | null; fingerprint: string | null; role: string | null; score: number; why: string[]; market: string[]; fit: FitJudgement }`
  - `interface TopTenInput { kits: Approval[]; matches: JobMatch[]; perfect: ReadonlySet<string>; postings: TechPosting[]; roles: TargetRole[]; decided: DecideRow[]; gaps: MarketGap[]; rules: FitRulesT; today: LocalDate; maxYears: number; target: number; careerSkills: string[] }`
  - `topTen(input: TopTenInput): { jobs: TopJob[]; pool: number; hidden: number }`
  - `MARKET_BASE` (exported constant, value chosen by the tuning test)

- [ ] **Step 1: Failing tests.**
  - Returns at most 10, sorted by score descending; ties go to the newer `postedAt`, then title.
  - A queue kit and a Market posting with the same URL give one job, `source: "queue"`.
  - The same company and title, case-insensitive, also give one job.
  - A Salesforce job (Never) is not in `jobs`, and `hidden === 1`.
  - A Market posting outside your target roles, or `levelCut !== "ok"`, or last seen more than 7 days ago, is not in the pool.
  - A staffing-agency Market posting scores exactly 10 below the same posting from a direct employer.
  - **Tuning:** a Market posting and a Good fit match with the same title, level and posted date (match `score` 50) are within 15 points of each other.
  - `market` lines carry only numbers from `decided`, `gaps` and `target` (e.g. "Software Engineer: 12 openings you could work in 30 days, median pay $105k").
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Score = `kitScore` (kits), or the match's own score with the same level / freshness terms (Good fits), or `MARKET_BASE` plus the same terms (Market).
  - Then add `fit.adjust` and the market strength: the `decided` row's score for the job's role × 0.2, rounded.
- [ ] **Step 4: Run** them. Expected: PASS.
- [ ] **Step 5: Commit** "Top 10: one ranking from your queue, Good fits and Market".

### Task 6: Top 10 on Apply, the night shift and MCP

**Files:**
- Create:
  - `components/TopTen.tsx` (replaces `components/TopFive.tsx`, which is deleted)
  - `app/actions/topTen.ts` (`addToGoodFits(fingerprint)`, `topTenToPlan(id)`)
- Modify:
  - `app/(app)/(career)/career/page.tsx` (load postings, decided and gaps the way the Market page does; render `TopTen`; give Good fits items that are also in the ten a "#n of your 10" badge and leave out their duplicate details)
  - `lib/agents/nightShift.ts:59`
  - `lib/mcp/tools.ts:85` (the `apply_queue` tool returns `topTen` with `{ rank, title, company, url, source, why, market }`; keep the field name `topFive` → rename to `topTen` and update the tool's description)
  - `lib/domain/positioningMemo.ts` (generalize `memoTask` to `planTask(title: string, notes: string, today)`, and keep `memoTask` as a caller of it)
- Test: `test/topTenActions.test.ts`

**Interfaces:**
- Consumes: `topTen`, `TopJob`, `FitTags`, `planTask`, `memoTaskOpen`.
- Produces: `addToGoodFits(input: unknown): Promise<ActionResult>` and `topTenToPlan(input: unknown): Promise<ActionResult>`.

- [ ] **Step 1: Failing tests.**
  - `planTask("Apply to Software Engineer at Pluralsight", "From your Top 10 on Apply.", day)` has `area: "career"`, `estimateMin: 60` and the same title.
  - **`addToGoodFits`:**
    - Builds a match whose `key` equals the key the Scout would make for that posting's URL, so a later sync never duplicates it.
    - Returns "Already in Good fits" when the key exists.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Each Top 10 row:** rank, title, company, place, pay, level and years, posted, source label, `FitTags`, `why` and `market` lines, the Mentor note when one exists (Task 8), then actions:
    - Queue jobs: Open and Add to Plan.
    - Good fit jobs: 👍 / 👎 (existing `MatchButtons`) and Add to Plan.
    - Market jobs: Add to Good fits, and Open.
  - **Fewer than 10:** "N jobs fit today; M are hidden by your rules."
  - **Old code:** remove `TopFive` and `topFive` once no caller is left.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Top 10 on Apply, in the night shift and the MCP server".

### Task 7: The memo and the brief point at the Top 10

**Files:**
- Modify:
  - `lib/domain/positioningMemo.ts` (`MemoInput` gains `top: TopJob[]`. `rulesMemo`'s action becomes "Apply to {top[0].title} at {top[0].company} this week." — preferring the first Salt Lake area job in `top` when there is one — and falls back to today's role sentence. `memoFacts` lists `top`'s first 3 instead of `saltLake.jobs` openings.)
  - `lib/agents/positioningMemo.ts` (pass `topTen(...).jobs`)
  - The morning brief's job section from Task 4 (a line naming Top 10 #1–3 with a link to `/career#top-ten`)
- Test: `test/positioningMemo.test.ts` (update)

**Interfaces:**
- Consumes: `topTen`, `TopJob`.
- Produces: `MemoInput.top`.

- [ ] **Step 1: Update the tests.**
  - With `top = [Pluralsight SE in Salt Lake City, Remote Co SE]`, `rulesMemo(...).action === "Apply to Software Engineer at Pluralsight this week."`
  - With `top = []`, it falls back to "Apply to two {role} openings this week."
  - A job hidden by rules never appears in `memoFacts`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove `memoSaltLake`'s job pick if nothing else uses it. Keep its counts for the Salt Lake fact line.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Memo and brief name your Top 10, not a pick of their own".

### Task 8: The Mentor, where it adds value

**Files:**
- Modify:
  - `lib/agents/mentor.ts` (morning slot only: add the ten's facts to the same model call, and parse `jobNotes`)
  - `lib/domain/mentor.ts` (a new observation `rules:hiding`)
  - `lib/domain/types.ts` (Settings: `topTenNotes?: { forDate: LocalDate; notes: { id: string; text: string }[] }`)
  - `components/TopTen.tsx` (show the note)
- Create: `lib/domain/topTenNotes.ts`
- Test: `test/topTenNotes.test.ts`

**Interfaces:**
- Consumes: `TopJob`, the Mentor's existing model call and `takeAiCall` gate.
- Produces:
  - `JobNotesOut = z.array(z.object({ id: z.string(), text: z.string().min(10).max(220) })).max(10)`
  - `notesFacts(jobs: TopJob[]): string[]`
  - `checkNotes(notes, jobs): { kept: {id,text}[]; dropped: { id: string; why: string }[] }`
  - Observation id `"rules:hiding"`

- [ ] **Step 1: Failing tests.** `checkNotes` drops a note when:
  - its `id` is not one of the jobs
  - it names another job's company and not its own
  - it has a number not in `notesFacts`
  - it only restates the rules (its words are all within that job's `why` and `market` lines)
  - it contains a link

  `checkNotes` keeps the others. **The observation `rules:hiding`:**
  - Appears when rules hide ≥ 30% of the week's jobs in your target roles, with the count and the top rule.
  - Is absent below that.

  **The observation `top:concentrated`:** appears when 5 or more of the ten share one employer or one role, naming it. It is absent below that.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Morning run:** compute `topTen`. If it has jobs, extend the prompt with the numbered facts and a `jobNotes` field. Ask for one line per job on what to stress from Tyler's own material (`search_material` results already in the Mentor's input) or a risk the rules miss, and say "Return no note for a job when you have nothing to add."
  - **Save:** check the notes, then save the kept ones to `settings.topTenNotes`.
  - **Offline or failed call:** no notes; jobs show rules reasons only.
  - **Display:** notes show only when `forDate` is today.
- [ ] **Step 4: Run** `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** "Mentor: a note per Top 10 job when it adds something, and when your rules cost you jobs".

### Task 9: Verify and open the PR

- [ ] **Step 1: Run** `npm run check` and `npm run build`. Expected: both pass.
- [ ] **Step 2:** Start the `atlas-dev` preview. Open `/career` at 375px and 768px, and check:
  - The rules card saves.
  - Tags show on Good fits.
  - The hidden count opens.
  - The Top 10 renders with sources and actions.
  - Note: `/career/market` 404s in local demo mode, so check the Salt Lake tags after deploy.
- [ ] **Step 3: Push the branch and open the PR.** The body says the migration `20261130120000_fit_facts.sql` must be applied by Tyler, and that until then new rows fail to store `fit_facts`. **Flag:** decide whether the store must strip the field when the column is missing. Recommended: apply the migration before merging.
