# Atlas in unison, PR 3: From insight to action — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn what Atlas knows into things Tyler does this week: who he knows at the companies in his Top 10, a "Job hunt today" card on Today, one tap to put Mentor advice, follow-ups and interview prep on his Plan, and a Mentor that reads his rejections.

**Architecture:**
- **Pure rules in `lib/domain`:** `referrals.ts`, `huntToday.ts`, and the task builders next to `planTask`.
- **One shared data source:** each new card reads the career context (`loadCareerContext`), so Today, Apply and People show the same jobs and people.
- **Plan tasks through one builder:** every new task goes through `planTask`, so a task is never added twice.

**Tech Stack:** Next.js 16, TypeScript strict, zod, Vitest. One migration file (a nullable column). No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-30-atlas-in-unison-design.md` (section "Order by value" item 3).

## Global Constraints

- Branch `atlas/unison-3`, stacked on `atlas/unison-2` (PR 2). Never push to main.
- `lib/domain` stays pure. Pages and actions go through `getContext()`; actions are zod-validated and return `ActionResult`.
- Migration is a file only (`supabase/migrations/20261130130000_contact_company.sql`): Tyler applies it. Until he does, nothing may break: a contact's `company` is written only when the form sends a non-empty value, and every read treats a missing value as none.
- Nothing is sent, applied for or messaged. A Plan task or a line on a card is the most any of this does. Tasks created by an agent run are limited to interview prep (Task 2) and never duplicate an open task with the same title.
- Every Plan task is built with `planTask(action, notes, today)` (`lib/domain/positioningMemo.ts`) and checked with `memoTaskOpen(tasks, title)` before it is created.
- Jobs come from the Top 10 (`loadTopTen` / `topTen`), level from `levelFit`, pay from `topReaches`, fit from `judge`, skills from `loadMySkills`. No task adds another rule or list.
- UI: semantic HTML, a label on every control, token colors only, 44px tap targets, 16px inputs on mobile, wraps at 375px.
- Run `npm run check` before each commit. Commit messages end with a blank line and `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Separate plain `git add <files>` and `git commit` commands (never `git add -A`).

## Review Focus

1. **A company name inside another** ("Acme" and "Acme Robotics"): a contact at Acme Robotics is not a referral for a job at Acme. Test in Task 1.
2. **A contact with no company** keeps working exactly as today (the notes-and-name match still finds them). Test in Task 1.
3. **An interview today or already past:** the prep task is dated today, never in the past, and none is created for a past interview. Test in Task 2.
4. **The same Mentor advice added twice,** or an interview synced twice: one task. Test in Task 2.
5. **An empty job hunt day** (no Top 10 jobs, no interviews, no follow-ups, no referrals): the card says so in one line and renders no empty lists. Test in Task 3.

---

### Task 1: Referrals: who you know at a company

**Files:**
- Create: `supabase/migrations/20261130130000_contact_company.sql`, `lib/domain/referrals.ts`
- Modify: `lib/domain/types.ts` (`Contact.company?: string | null`), `lib/domain/career.ts` (`contactForCompany`), `app/actions/people.ts` (`createContact`, `updateContact`), the contact form component they serve, `lib/domain/topTen.ts`, `lib/agents/careerContext.ts`, `components/TopTen.tsx`, `app/(app)/people/page.tsx`
- Test: `test/referrals.test.ts`

**Interfaces:**
- Produces:
  - `sameCompany(a: string, b: string): boolean` in `lib/domain/referrals.ts`: true when the names are equal after normalizing: lowercase, punctuation dropped, a trailing company suffix dropped (inc, llc, ltd, corp, corporation, co, company). "Acme, Inc." equals "acme"; "Acme" does not equal "Acme Robotics".
  - `contactForCompany(company, contacts)` keeps its signature. A contact whose `company` is `sameCompany` wins; otherwise the existing notes-and-name match runs, unchanged.
  - `REFERRAL_BONUS = 15`.
  - `TopTenInput` gains `contacts?: readonly Contact[]`. `TopJob` gains `referral?: { id: string; name: string }`.
  - `referralsFor(jobs: readonly Pick<TopJob, "id" | "title" | "company">[], contacts: readonly Contact[]): { contact: Contact; jobs: { id: string; title: string; company: string }[] }[]`: each contact with a company in the list, with their jobs, in Top 10 order.
  - `CareerContext` gains `contacts: Contact[]` (a failed read is named "contacts" in `failed`).

- [ ] **Step 1: Write failing tests** in `test/referrals.test.ts`:
  - `sameCompany("Acme, Inc.", "acme") === true`; `sameCompany("Acme", "Acme Robotics") === false`; `sameCompany("", "Acme") === false`.
  - `contactForCompany("Acme", [c({ name: "Sam", company: "Acme Inc" })])` returns Sam; with `company: "Acme Robotics"` and no mention in notes it returns undefined.
  - A contact with no `company` and notes "works at Acme" is still found for "Acme" (today's behavior).
  - **Top 10.** With `contacts: [Sam at Acme]`:
    - The Acme job scores exactly 15 above the same job with no contacts.
    - Its `why` contains "you know Sam there".
    - Its `referral` equals `{ id, name: "Sam" }`.
    - A job at "Acme Robotics" gets none of the three.
  - `referralsFor` returns Sam with the Acme job, and no entry for a contact whose company is not in the list.
  - The migration file contains `add column if not exists company text`.
- [ ] **Step 2: Run** `npx vitest run test/referrals.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Form.** A "Company" text field (max 120 characters, optional) on the contact form. `createContact` and `updateContact` accept it. They include `company` in the write only when it is non-empty or the contact already has one; clearing an existing one writes `null`.
  - **Top 10 card.** A job with a `referral` shows "You know {name} there" with a link to `/people`.
  - **People page.** A card "People at your Top 10 companies" from `referralsFor(top.jobs, contacts)`: each person with the job titles. A one-line hint when there are none: "Add a company to a contact and they show here when a Top 10 job is at that company."
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Referrals: a company on each contact, shown on the Top 10 and People".

### Task 2: Add to Plan: Mentor advice, follow-ups, interview prep

**Files:**
- Create: `lib/domain/planTasks.ts`, `lib/agents/prepTasks.ts`
- Modify: `app/actions/career.ts` (two actions), `components/MentorCard.tsx` (and a small client button component), the place the follow-ups due list renders on Apply (find it from `followUpsDue(`), the sync step that loads the career snapshot (`loadCareerSnapshot` in `lib/agents/sync.ts`)
- Test: `test/planTasks.test.ts`

**Interfaces:**
- Consumes: `planTask`, `memoTaskOpen` (`lib/domain/positioningMemo.ts`), `MentorInsight`, `TrackedInterview`, `Application` (`lib/domain/types.ts`), `addDays` (`lib/domain/dates.ts`).
- Produces, in `lib/domain/planTasks.ts`:
  - `insightTask(i: Pick<MentorInsight, "action" | "title">, today)`: `planTask(i.action, "From the Mentor: {title}", today)`.
  - `followUpTask(a: Pick<Application, "company" | "role">, today)`: title "Follow up with {company} about {role}", notes "No reply in a week. From Apply.", `estimateMin` 15.
  - `prepTask(iv: Pick<TrackedInterview, "company" | "role" | "round" | "start">, today)`: `null` when the interview's date is before today. Otherwise title "Prepare for {round} at {company} ({role})", notes "Interview on {date}. From your Tracker.", day = the day before the interview, or today when that is earlier than today.
  - `insightToPlan(insightId: string): Promise<ActionResult>` and `followUpToPlan(applicationId: string): Promise<ActionResult>` in `app/actions/career.ts`.
  - `ensurePrepTasks(store, interviews: readonly TrackedInterview[], today): Promise<number>` in `lib/agents/prepTasks.ts`: creates each missing prep task and returns how many it made.

- [ ] **Step 1: Write failing tests** in `test/planTasks.test.ts`:
  - `insightTask({ action: "Tailor your resume to the Cricut role.", title: "Tailor first" }, "2026-12-01")` has that title, notes "From the Mentor: Tailor first", area "career", day "2026-12-01".
  - `followUpTask({ company: "Cricut", role: "Software Engineer" }, d).title === "Follow up with Cricut about Software Engineer"`, and `estimateMin === 15`.
  - `prepTask` for an interview starting 2026-12-04:
    - With today 2026-12-01, the day is "2026-12-03".
    - With today 2026-12-04, the day is "2026-12-04".
    - With today 2026-12-05, the result is `null`.
  - `ensurePrepTasks` on a memory store with two upcoming interviews creates 2 tasks; a second run creates 0; a past interview creates none.
  - The two actions' source goes through `getContext()` and `memoTaskOpen(`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Give `planTask` an optional fourth argument for the estimate: `planTask(action, notes, today, estimateMin = 60)`.
  - An "Add to Plan" button on each Mentor insight, and on each follow-up due.
  - Both actions answer "Added to today's Plan" or "Already on your Plan", and revalidate `/` and `/plan`.
  - The sync calls `ensurePrepTasks` with the snapshot's interviews after it loads them, inside its existing error handling, and notes the count in its run trace.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Add to Plan: Mentor advice, follow-ups and interview prep become Plan tasks".

### Task 3: "Job hunt today" on Today

**Files:**
- Create: `lib/domain/huntToday.ts`, `components/HuntToday.tsx`
- Modify: `app/(app)/page.tsx`
- Test: `test/huntToday.test.ts`

**Interfaces:**
- Consumes: `loadCareerContext`, `loadTopTen(ctx, c)`, `referralsFor` (Task 1), `followUpsDue` (`lib/domain/careerPrep.ts`), the career snapshot's `interviews`, `prepTask` / `memoTaskOpen` (Task 2), `AddJobToPlan` (`components/client/TopTenActions.tsx`).
- Produces:
  - `HUNT_APPLY = 3`, `HUNT_DAYS = 7`.
  - `interface HuntToday { apply: TopJob[]; interviews: { company: string; role: string; round: string; start: string; prepOnPlan: boolean }[]; followUps: { id: string; company: string; role: string }[]; referrals: { name: string; contactId: string; company: string; title: string }[]; appliedToday: number; goal: number; empty: boolean }`
  - `huntToday(input: { top: readonly TopJob[]; interviews: readonly TrackedInterview[]; applications: readonly Application[]; approvals: readonly Approval[]; contacts: readonly Contact[]; tasks: readonly { title: string; status: string }[]; today: LocalDate; goal: number }): HuntToday`

- [ ] **Step 1: Write failing tests** in `test/huntToday.test.ts`:
  - `apply` is the first 3 of `top`, in order.
  - `interviews` holds those starting today through today + 7 days, soonest first. `prepOnPlan` is true when an open task has the prep task's title.
  - `followUps` equals `followUpsDue(applications, approvals, today)` mapped to id, company and role.
  - `referrals` lists a contact once per Top 10 job at their company, for the first 3 jobs only.
  - `appliedToday` counts applications with `appliedOn === today`. `goal` is passed through.
  - With everything empty, `empty === true`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Card.** It sits on Today right above the Ready card, titled "Job hunt today". Four short sections, each shown only when it has items:
    - **Apply to these** (rank, company, title, Add to Plan, Open): with "{appliedToday} of {goal} applied today".
    - **Interviews this week:** the date, and "prep is on your Plan" or an Add to Plan button.
    - **Follow up:** Add to Plan.
    - **Ask for a referral:** "{name} at {company} for {title}", linking to `/people`.
  - When `empty`: one line, "Nothing to chase today. The Scout adds jobs at every sync."
  - **Data.** The page loads the context once (no skills) and passes the Top 10 from it.
  - **Daily goal.** It comes from the Mentor's daily plan setting (`dailyPlan(settings)` in `lib/agents/mentor.ts`).
- [ ] **Step 4: Run** `npm run check` and `npm run build`. Expected: both exit 0.
- [ ] **Step 5: Commit** "Today: Job hunt today, what to apply to, prepare for, follow up on and who to ask".

### Task 4: The Mentor reads your rejections

**Files:**
- Modify: `lib/domain/mentor.ts`, `lib/agents/mentor.ts`
- Test: `test/mentorRejections.test.ts`

**Interfaces:**
- Consumes: `funnel`, `findings`, `Finding` (`lib/domain/outcomes.ts`).
- Produces: `MentorInput.findings?: Finding[]`, and an observation with id `"results:rejections"`.

- [ ] **Step 1: Write failing tests** in `test/mentorRejections.test.ts`:
  - With findings containing `fast-screen` ("9 of 11 rejections came within 10 days…"), `observe` returns an observation `results:rejections`: area `results`, a fact that is that finding's text, an action about tailoring and level, and a metric equal to the finding's id plus the count it names.
  - With findings equal to only `none-sent` or only `early-read`, there is no `results:rejections` observation.
  - With `findings` undefined, `observe` returns what it returns today (compare ids with and without).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `mentorInput` sets `findings: findings(funnel(applications, today))` from the applications it already loads.
  - Use the first finding that is not `none-sent` or `early-read`; severity 60.
  - If `observe` already raises an observation built from the same funnel finding (check `replies:` and `results:` ids), make this one replace it, not add a second, and say which in the report.
- [ ] **Step 4: Run** `npm run check`. Expected: exit 0.
- [ ] **Step 5: Commit** "Mentor: reads your rejections and says what they have in common".
