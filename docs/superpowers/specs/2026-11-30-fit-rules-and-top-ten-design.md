# Fit rules and the Top 10 (design, 30 Nov 2026)

Two parts, built in this order: **Part 1 Fit rules** (Bad Fit / Good Fit), then **Part 2 Top 10 to apply to**. Part 2 ranks with Part 1's rules.

## Why

- Tyler is aiming for a well-paid early-career engineering job (north star). Atlas shows jobs he would never take: Windows shops, Azure stacks, Salesforce roles. Each one costs a look and a thumb.
- "Apply to these 5 today" ranks only jobs already 👍'd, with terse reasons. Tyler wants Atlas to say which **10** to apply to, best fit first, each with its full details and the reasons from the market research and the mentor.

## Goals

- Tyler sets, per item, one of four levels: **Must have**, **Prefer**, **Prefer to avoid**, **Never**.
- Five areas: **Operating system**, **Cloud**, **CRM**, **Industry**, **Language**.
- The rules apply everywhere Atlas proposes jobs: Apply (Good fits, Top 10), the daily brief's job findings, and the Scout's matches.
- Each job shows a colored tag per area, naming what the posting uses, or "not listed".
- Apply shows 10 recommended jobs, ranked best fit first, with details, market reasons and a mentor note.

## Non-goals (Not Doing)

- No AI labelling of postings: rules only (at $0, one call per posting is past the free tier).
- No auto-dismiss or deletion: hidden jobs stay stored and come back if a rule changes.
- Nothing is sent or applied for. The Top 10 recommends; Tyler applies on his MacBook.

## Anti-goals (a failure even if it works)

- A rule that silently hides good jobs. Every hidden job must be countable ("4 hidden by your rules") and openable, and every tag must say which rule it hit.
- A false match from a shared word. Example: today `skills.ts` lists "hubspot" as a term of **Salesforce**, so a Salesforce: Never rule built on it would hide HubSpot jobs.
- Colour alone carrying meaning: every tag has a symbol too.

## Decisions (Tyler's)

| Decision | Choice |
|---|---|
| Levels | Must have, Prefer, Prefer to avoid, Never (per item) |
| Must have, area not listed in the posting | **Keep** the job, tag "not listed" (option a). Must have hides only when the area is listed and none of your must-haves are in it |
| Areas | OS, Cloud, CRM, Industry, Language |
| Where rules apply | Apply (Good fits, Top 10), daily brief job findings, Scout matches |
| Tags on each job | Every area always shown, named or "not listed" |
| Top 10 order | Best fit to least |
| Top 10 pool | Good fits, the Apply Queue **and Market's postings** |

## Approaches considered

- **A. Rules only (chosen).** Term lists per item, read from the posting's title and text; industry from an employer tag, plus words. Free, instant, testable. Misses are fixed by adding terms.
- **B. AI labels each posting.** Better on context, but one model call per posting is hundreds a day: past the Gemini free tier. Rejected.
- **C. Rules plus AI for borderline jobs.** A later option if A misses too often.

## Part 1: Fit rules

### Detecting what a posting names (lib/domain/fitRules.ts, pure)

- A **catalog** per area: each item has a name and its own terms, separate from `skills.ts` (whose groups mix items, e.g. HubSpot under Salesforce).
  - OS: macOS (mac, macos, apple), Windows (windows server, windows 10/11, active directory, powershell, .net framework, intune), Linux (linux, ubuntu, rhel, bash).
  - Cloud: AWS, Google Cloud (gcp, google cloud), Azure.
  - CRM: HubSpot, Salesforce (salesforce, sfdc, apex, sales cloud, service cloud), Dynamics 365, Zoho, Pipedrive.
  - Industry: an employer map (Intermountain Health → Healthcare, etc.), plus words (patient, clinical, hospital, EHR, HIPAA → Healthcare). Further industries: Finance, Government/defense, Retail, Education, Gaming, Crypto.
  - Language: reuse the `skills.ts` Languages group (it has its own terms per language).
- `detect(title, text, company) → FitFacts`: per area, the items named. An item listed beside an alternative ("AWS or Azure", "AWS/Azure/GCP") is marked `alongside`.
- **Detected when a job is found, stored on it.** Neither a match nor a Market posting keeps the full text, but both see it when made: the Scout in `matchRow` (lib/agents/career.ts), the Market sync in `normalize` (lib/integrations/jobBoards.ts, jobFeeds.ts). So `job_matches` and `tech_postings` each get a `fit_facts` jsonb column (one migration, RLS unchanged, Store fields, demo seed). Older rows with no facts are detected from their title, company and skills only, and their tags say "not checked".

### Judging a job against your rules (pure, at read time)

- `judge(facts, rules) → { hidden: boolean; reasons: string[]; adjust: number; tags: Tag[] }`.
  - **Never:** an item named → hidden. If the item is only `alongside` an allowed one → treated as Prefer to avoid instead.
  - **Must have:** the area is listed and none of the must-haves are in it → hidden. Not listed → kept.
  - **Prefer:** +10 per item named. **Prefer to avoid:** −15 per item named.
- Judged when shown, not when found, so a rule change takes effect at once and nothing is lost.
- Each tag: area, items, and a tone: must/prefer (green ✓, solid / outline), avoid (amber ~), never (red ✕), no rule (grey), not listed (grey).

### Where the rules live

- `settings.fitRules`: `{ [area]: { [item]: "must" | "prefer" | "avoid" | "never" } }`, validated with zod. Saved by a server action through `getContext()`, which returns `ActionResult` and calls `audit()`.
- Starting rules:
  - OS: Mac Must have, Windows Never.
  - Cloud: AWS Prefer, Google Cloud Prefer, Azure Never.
  - CRM: HubSpot Prefer, Salesforce Never.
  - Industry: Healthcare Prefer to avoid.
  - Language: TypeScript Prefer, Python Prefer.

### Screens

- **Apply → "Good Fit / Bad Fit rules"** card: one row per area, each item with a 4-way choice (a segmented control, 44px taps), an "add item" picker from the catalog, and Save.
- **Tags** on each job in Good fits, Top 10 and the brief's job findings.
- **Hidden jobs:** a line under Good fits ("4 hidden by your rules · Show"), opening them with their reasons.

## Part 2: Top 10 to apply to

- **Replaces "Apply to these 5 today"** on Apply.
- **Pool:** jobs not hidden by your rules, from three places:
  - Open Good fits (last 14 days, not dismissed).
  - Pending Apply Queue kits.
  - **Market postings:** active (seen in the last 7 days), in one of your target roles (`roleFor`), and at your level (`levelCut` "ok").
- **One job, one entry.** A Market posting that is also a match (same link, or same company and title) shows once, as the match, since that one has the thumbs and the kit.
- **Score:**
  - Matches and kits: today's `topFive` score (fit score, Perfect fit, entry level, freshness, years, senior penalty).
  - Market postings (no fit score of their own): a base for matching a target role, plus the same entry-level, freshness and years terms. Staffing agencies −10. The builder tunes the base so a Market posting and a match with the same signals land close together, and adds a test for that.
  - Plus the fit-rule adjustment.
  - Plus market strength for the job's role: the `marketDecide` row's score, scaled to 0–20.
  - Ties: newest first.
- **Each job shows:**
  - Rank, title, company, city or remote, pay, level and years asked, posted date, source, and the link.
  - Fit tags.
  - Its state and action:
    - In your queue.
    - A Good fit, with 👍/👎.
    - **From Market:** an **Add to Good fits** button. It makes a match from the posting (same key rules as the Scout, so a later sync never duplicates it), which you then 👍 into your queue as usual.
    - Where it came from (Queue, Good fit, Market) as a small label.
  - **Market reasons (rules):** demand for its role (openings this week), median pay against your target, and how much of what the posting asks you already cover (skills you have vs lack).
  - **Mentor note (one AI call a day for all 10):**
    - Made in the morning run and saved with the date.
    - The model gets each job's facts and returns one line per job (why apply, or what to stress).
    - Checked like the memo: every number must be in the facts, and each note must name its job's own company or role. A note that fails is dropped, and that job shows its rules reason only.
    - Gated by `takeAiCall`, with an offline fallback.
- Fewer than 10 jobs in the pool: show what there is, and say how many and why.

## Working in unison (Tyler, 30 Nov 2026)

Atlas works as one system: a rule or ranking is decided once and every part of the app uses that one answer. No page keeps its own copy.

- **One source for each answer:**
  - `fitRules.judge` decides what is hidden and how each job is tagged.
  - `topTen` (lib/domain, pure) decides the ten and their order.
  - Every page, agent and tool calls these two; none re-implements them.
- **The Top 10 replaces `topFive` everywhere it is used today:**
  - the Apply page
  - the night shift (lib/agents/nightShift.ts)
  - the MCP `apply_queue` tool (lib/mcp/tools.ts)
- **Fit rules reach every place that proposes or points at a job:**
  - Scout matches and the brief's job findings
  - Good fits
  - Market's Salt Lake card (tags shown; Never jobs marked)
  - The positioning memo: its "Do this week" never names a job your rules hide, the same way it skips staffing agencies today.
  - The Mentor: an observation when your rules hide a large share of a week's jobs, so it can say whether a rule is costing you openings.
- **Actions link the parts:**
  - **Add to Plan** on a Top 10 job makes a Plan task "Apply to {title} at {company}". It uses the memo's Add to Plan, so a job is never on the Plan twice.
  - The morning brief names the first three of your ten.
- **Same words, same colors.** The tags, levels and colors are one component (`FitTags`), used on every page.

### No redundancy

- **One job pick, not three.** Today the memo picks its own Salt Lake job for "Do this week" (`memoSaltLake`), and Apply picks its own five. After this change the memo's action names **Top 10 #1** (in the Salt Lake area when one is there), so the two never disagree.
- **One list of each job.** A job in the Top 10 is not repeated in full under Good fits. There it carries a "#3 of your 10" badge and its thumbs, and the details live in the Top 10.
- **One set of market facts.** The Top 10's market reasons read the same rows the memo and Market use: `marketDecide` for roles, gaps for skills, pay medians. They are never re-counted.
- **One morning AI run.** The Top 10's mentor notes are part of the Mentor's morning run (lib/agents/mentor.ts), in the same model call. There is no new agent and no second call.

### The Mentor, when it adds value

- **Speaks only when it adds something.** A note that only restates the rules' reasons (role, pay, level, freshness) is dropped by the check, and the job shows its rules reasons alone. Rule from the Mentor's design: it may say nothing.
- **Where it adds value:**
  - Per Top 10 job: what to stress from your own material (resume and projects, via `search_material`), or a risk the rules can't see.
  - Your rules: when a Never or Must have rule hides a large share of the week's jobs in your target roles, an observation with the count, so you can decide if the rule is worth what it costs.
  - The ten as a whole: when they lean on one employer or one role, it says so once.
- **Stays rules-first.** The Mentor reads the facts. It never adds a job, changes a rank or edits a rule.

## Testing

- **Unit tests (Vitest):**
  - Detection: per area, the HubSpot-vs-Salesforce case, "AWS or Azure" as `alongside`, Intermountain → Healthcare.
  - `judge`: each level, and Must have with the area not listed.
  - Top 10 order and pool.
  - The mentor-note check.
- **Golden cases from today:** the Intermountain jobs, a staffing-agency job, a Windows-only posting.
- Check `/career` at 375px and 768px.

## Left to the builder

- Exact term lists beyond those above, and the industry map's first entries (start with the Utah seed's employers).
- The tag layout on small screens (wrap vs "+n").
- Where the Top 10's mentor call hangs in the morning run (mentor morning slot or Scout).
