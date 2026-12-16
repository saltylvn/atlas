# Atlas 2.0

[![CI](https://github.com/saltylvn/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/saltylvn/atlas/actions/workflows/ci.yml)

A production multi-agent AI system I designed, built and use every day: my personal chief of staff, delivered as an installable web app. It organizes my week, navigates my career and sharpens my builds.

An orchestrator directs specialist agents that read my calendar, inbox, news feeds and bills, write two briefs a day, track the tech job market, answer questions from my own data with their sources, and mentor me daily. Agents draft, plan and recommend. Nothing leaves the app without my approval.

![Atlas 2.0: three desks (Daily, Career, Build), the market data pipeline from raw job postings to fit and gaps, the MCP server with its 10 read-only tools, and how it is built](docs/showcase/atlas-2-project.png)

**Live demo:** https://atlas-demo-eight-fawn.vercel.app (fictional data, read-only, no sign-in).

**Status:** live in production for one owner, behind sign-in with two factors. The demo above runs the same code with `ATLAS_PUBLIC_DEMO=1`: fictional data, nothing saved, no outside calls.

## At a glance

| | |
| --- | --- |
| **The problem** | A job search and a busy week spread across a dozen apps: calendar, inbox, job boards, news, bills, notes. Hours a week go to tab-hopping and re-reading, and good leads get lost. |
| **What Atlas does** | Specialist AI agents read those sources on a schedule and turn them into two briefs a day, a capacity-aware week plan, a ranked job pipeline with fit and gaps, and answers from my own data with their sources. |
| **The outcome** | About 10 hours a week back (per-automation estimates in [`lib/domain/playbook.ts`](lib/domain/playbook.ts)), in daily use since launch, running on free tiers (Vercel Hobby, Supabase Free, Gemini free tier). |
| **How it stays safe** | Agents draft and recommend; nothing is sent, submitted or deleted outside the app without me. Two-factor sign-in enforced in the database, row-level security, an outbound allowlist, a kill switch and an append-only audit trail. |
| **Proof of quality** | 1,928 tests and 763 labeled eval cases across 13 suites gate every pull request; 56 versioned database migrations; a written threat model and NIST CSF 2.0 mapping. |

**Reading this as a hiring manager?** Start with [Why it matters](#why-it-matters), then the [live demo](https://atlas-demo-eight-fawn.vercel.app).
**Reading this as an engineer?** Start with [What I built](#what-i-built), [the agent loop](lib/agents/runtime/loop.ts) (118 lines) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contents

- [Why it matters](#why-it-matters)
- [Run it](#run-it)
- [Highlights](#highlights) and [Three desks](#three-desks)
- [The market data pipeline](#the-market-data-pipeline)
- [What I built](#what-i-built) and [How it works](#how-it-works)
- [Engineering practice](#engineering-practice), [Stack](#stack) and [Repository layout](#repository-layout)
- [Docs](#docs), [Every screen](#every-screen) and [Principles](#principles)

## Why it matters

The same problems show up inside any company that wants to put AI agents to work, so Atlas is built the way I would build them for a team:

- **Value you can measure.** Each automation carries an estimate of minutes saved per week, and the roadmap is ordered by minutes saved for the effort. The QA agent reviews the whole system weekly with ranked findings and evidence.
- **AI you can trust with real data.** Rules compute every fact and the model only judges and words them; a guard throws away any model text that states a number the rules did not produce. Answers from Ask Atlas cite their sources.
- **Controlled risk.** A human approves everything outward-facing. Integrations are read-only by default, every outbound request goes through one allowlisted fetch layer, and every MCP call leaves an audit row.
- **Controlled cost.** One model router with a daily call budget, token and cost logging per agent, and a rules-only path for every AI feature, so an outage or an empty budget degrades the product instead of breaking it.
- **Quality as a release gate.** Each agent has a labeled eval suite with a bar it must clear; a suite below its bar fails the build, the same as a failing test.

## Run it

Needs Node 24 or later.

```bash
npm install && npm run dev
```

Open http://localhost:3000. Demo mode needs no keys: with no Supabase settings Atlas runs on fictional data held in memory, with a banner that says so. `npm run check` runs lint, types and tests; [docs/DEPLOY.md](docs/DEPLOY.md) covers going live and hosting the public demo.

```bash
npm run check      # lint, type check and unit tests: the one check command
npm run evals      # the agent eval suites, with a scores table
npm run ci:local   # every CI step (check, evals, audit, secret scan, build) before a push
```

To go live (Supabase, Google sign-in, MFA, Vercel), follow [docs/DEPLOY.md](docs/DEPLOY.md). To install on iPhone or iPad: open the site in Safari, Share, **Add to Home Screen**, then turn on the morning notification in Connectors. Every morning around 6 AM a scheduled job syncs the inbox, builds the brief and pushes its first lines to the phone; "Hey Siri, add to Atlas" drops a thought into the backlog from anywhere.

## Highlights

- **Three desks.** Daily, Career and Build: two briefs a day, the tech job market with fit and gaps, and a build cycle with a system design worksheet before the code.
- **The whole tech job market, not only my roles.** Demand, pay and skills across the market and by place, a second market bot (the Market Researcher) and a weekly positioning memo.
- **Target roles, resumes and the Career Map live in Atlas.** Up to six target roles, a resume per role scored with the reasons shown, and a ladder per role.
- **One rule, used everywhere.** One level rule, one pay rule and the same fit rules on every list, so the brief, the Top 10, the Market page and the MCP tools cannot disagree.
- **MCP server:** 10 read-only tools, including `my_projects`, which gives Claude my GitHub projects as searchable proof.
- **The same gate locally and in CI:** `npm run ci:local` runs every CI step before a push.
- **By the numbers:** 1,928 tests, 763 labeled eval cases across 13 suites, and 56 migrations.

## Three desks

| Desk | What it is for | What is in it |
| --- | --- | --- |
| **Daily** | Keeps me organized and saves me time, with insight into optimizing my week ahead. | Two AI briefs a day, calendar, week plan, people, inbox and news. |
| **Career** | My career navigation system. It helps me level up and grow the value I deliver to a company, team or client. | The tech job market (demand, pay, skills), the Career Map and target roles, my fit and gaps, and a daily AI mentor. |
| **Build** | My optimization assistant for better builds: system design, architecture and planning before any code. | A system design worksheet, architecture patterns (each with a real example in Atlas) and a build cycle with a checklist per stage. |

## The market data pipeline

From raw job postings to where the market is going. Every number is arithmetic over stored postings. A model may word the report afterwards; it may not add a number.

| Step | What happens | Where to look |
| --- | --- | --- |
| 1. Ingest | The Scout reads public job feeds, APIs and company careers boards on a schedule. | [`lib/agents/scout.ts`](lib/agents/scout.ts), [`lib/domain/jobSources.ts`](lib/domain/jobSources.ts) |
| 2. Clean | Duplicates are merged across sources and each posting is tagged by role, level, location, pay and skills. Every run counts its own data quality. | [`lib/domain/techMarket.ts`](lib/domain/techMarket.ts) |
| 3. Analyze | Daily snapshots build a history: demand and median pay per role, and the skills in demand averaged over eight weeks. Every figure carries its sample size, and one company's postings are capped so a large employer cannot set the market. | [`lib/domain/marketSnapshot.ts`](lib/domain/marketSnapshot.ts), [`lib/domain/skillStats.ts`](lib/domain/skillStats.ts) |
| 4. Fit and gaps | The Analyst ranks roles by what I can already show and ranks my skill gaps by demand. The Mentor turns that into one action for today. | [`lib/domain/roleOutlook.ts`](lib/domain/roleOutlook.ts), [`lib/domain/market.ts`](lib/domain/market.ts) |

## What I built

| Area | What it does | Where to look |
| --- | --- | --- |
| Agent orchestration | One orchestrator (the Chief of Staff) routes scheduled and on-demand work to nine specialists and a QA agent. Each has one job and a written list of what it never does. Every run has a deadline and a step-by-step trace. | [`lib/agents/`](lib/agents), [`agents/`](agents), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Rules plus AI judgment | Rules compute every fact. The model only decides what matters most and how to say it, and its output is discarded if it states anything the rules did not produce. | [`lib/domain/`](lib/domain), [`lib/ai/`](lib/ai) |
| Reliable model calls | One router in front of Gemini and Claude. Calls are hedged with a fallback model, bounded by the run's deadline, and every AI feature has a rules-only path. | [`lib/ai/model.ts`](lib/ai/model.ts), [`lib/ai/gemini.ts`](lib/ai/gemini.ts) |
| Connectors | Gmail, calendar (iCal), RSS, Notion, GitHub and Figma through one fetch layer: HTTPS only, allowlisted hosts, timeouts and size caps. Stored tokens are sealed with AES-256-GCM. | [`lib/integrations/`](lib/integrations), [`lib/security/`](lib/security), [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) |
| Retrieval (Ask Atlas) | Hybrid search over Postgres full-text and pgvector, reciprocal rank fusion, a similarity floor set from an eval, and answers that cite their sources. | [`lib/knowledge/`](lib/knowledge), [docs/RAG.md](docs/RAG.md) |
| Mentor | Three reviews a day. Each insight names the facts it rests on and one action for today, and the agent remembers what was dismissed. | [`lib/agents/mentor.ts`](lib/agents/mentor.ts), [docs/CAREER-DESK.md](docs/CAREER-DESK.md) |
| Mission Control | A live map of the orchestration drawn from the agents' own activity log, with run traces, Run now and Pause, connection health and the weekly QA review. | [`lib/domain/orchestration.ts`](lib/domain/orchestration.ts) |
| Human in the loop | Agents draft; I approve and send from my own apps. An outbound kill switch and an append-only audit trail back that up. | [docs/SECURITY.md](docs/SECURITY.md) |
| Evals and tests | 1,928 tests and 763 labeled eval cases across 13 suites on every pull request, each suite with a bar it must clear. | [`lib/evals/`](lib/evals), [`test/`](test), [docs/EVALS.md](docs/EVALS.md) |
| Security | Mapped to NIST CSF 2.0: single-owner sign-in with TOTP enforced in the database, row-level security, a nonce-based CSP, a threat model and a written security review. | [docs/NIST-CSF.md](docs/NIST-CSF.md), [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md), [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md) |

Estimated time saved: about 10 hours a week across the daily automations. The per-automation estimates are in [`lib/domain/playbook.ts`](lib/domain/playbook.ts).

## How it works

### Mission Control

![Mission Control: the orchestration map with a run in progress, and a run trace](docs/showcase/mission-control.png)

One orchestrator routes scheduled (Vercel cron) and on-demand work to the specialists. Every run has a deadline, 60 seconds on a page and 300 on a schedule, and every step is traced: which agent, rules or model, and how long it took. Mission Control draws its live map from that activity log, so there is no separate telemetry to maintain. A QA agent reads the same log and reviews the whole system once a week.

### The agent loop

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/atlas-2-technical.png">
  <img alt="Atlas 2.0 build notes: the rule for what counts as an agent, the 118-line agent loop, the typed state, the number check, the module boundaries, and what broke with each fix" src="docs/showcase/atlas-2-technical-light.png">
</picture>

Five AI agents run on one loop of 118 lines. Each cycle the model returns one action, a tool call or "done", that must match a zod schema. "Done" is refused while checks are open, a reviewer runs before anything is accepted (code first, then a judge model), and the state is saved after every step. Each run has a step cap and a model-call budget.

### The MCP server

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/atlas-mcp-server-dark.png">
  <img alt="The Atlas MCP server: one call end to end from Claude on an iPhone, the one-time OAuth sign-in, where the server sits in Atlas, five decisions with reasons, and the limits on every call" src="docs/showcase/atlas-mcp-server.png">
</picture>

Claude reads Atlas through a remote MCP server: 10 read-only tools behind OAuth 2.1 with PKCE, a stateless endpoint, and an audit row for every call. A test fails the build if a tool ever writes. How it was built, and every decision: [docs/MCP-BUILD.md](docs/MCP-BUILD.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/atlas-mcp-server-technical.png">
  <img alt="The MCP build for engineers: the OAuth flow on the wire with status codes, the gate and its decision table, the tool wrapper, the test that enforces read-only, and the known limits" src="docs/showcase/atlas-mcp-server-technical-light.png">
</picture>

### Rules compute the facts, the model makes the judgment calls

![The pipeline: connect, collect, compute, judge, deliver; the guard; hedged model calls](docs/showcase/rules-and-judgment.png)

Connectors bring the data in and plain TypeScript turns it into facts. The model words a brief or picks what matters most, then a guard checks its text against those facts: a number the rules did not produce means the text is thrown away and the rules-written version ships. Model calls are hedged. The first-choice model gets a head start, a faster fallback joins at 45% of the wait, and the first good answer wins.

### Retrieval, mentoring and quality

![Ask Atlas retrieval steps, the Mentor's daily reviews, and tests and evals](docs/showcase/retrieval-mentoring-quality.png)

Ask Atlas searches twice (Postgres full-text and pgvector), fuses the two rankings, drops weak matches under a similarity floor of 0.775 and passes the top six passages to the model, which answers from those passages only and lists its sources. Embeddings (`gte-small`, 384 dimensions) are generated inside Supabase, so indexing sends no text to an outside service. [docs/RAG.md](docs/RAG.md) has the eval that set the floor.

The images are simplified: they use sample data and do not show every agent.

## Engineering practice

- Every change ships through a pull request. Lint, type check, tests, agent evals, a dependency audit, a build and a secret scan must pass, and GitHub Actions are pinned to commit SHAs.
- `lib/domain` is pure logic with no I/O and imports nothing outside itself, which is why it has the densest tests.
- zod validates every boundary: server actions, model output and integration responses.
- An eval suite that drops below its bar fails the build. Known gaps are printed on every run, not hidden.
- Secrets live in the host's encrypted settings, never in the repository.

## Stack

Next.js 16 (App Router, server components, server actions), React 19, TypeScript strict, Tailwind CSS 4, Supabase Postgres and Auth with row-level security, pgvector with `gte-small` embeddings (Supabase Edge Function), Gemini or Claude behind one model router, zod, Vitest, Vercel (hosting and cron), GitHub Actions.

## Repository layout

```
app/              routes: pages, server actions, API routes (cron, MCP, OAuth). Thin: validate, then call a runner.
lib/agents/       the orchestrator, the specialists and the shared agent loop (runtime/)
lib/domain/       pure business logic with no I/O: scheduling, fit, market math, guards. The densest tests.
lib/ai/           the model router (Gemini or Claude), budget gate and fallbacks
lib/knowledge/    Ask Atlas: hybrid retrieval and grounded answers
lib/integrations/ Gmail, calendar, feeds, Notion, GitHub, Figma, behind one allowlisted fetch layer
lib/security/     safeFetch, token sealing (AES-256-GCM), CSP, rate limits
lib/mcp/          the read-only MCP server's tools
lib/evals/        labeled eval cases per agent
agents/           each agent's written instructions, versioned and reviewed like code
supabase/         56 SQL migrations with row-level security, and the embeddings Edge Function
extension/safari/ Atlas Autofill, the browser extension that fills job forms (it never submits)
test/             Vitest suites, including the eval runner
docs/             architecture, security, threat model, evals, RAG, deploy guides
```

## Docs

**Start here**

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): layers, data flow, the agent model, why the planner is not an LLM.
- [docs/SECURITY.md](docs/SECURITY.md): controls, secrets, the kill switch, incident response and recovery.
- [docs/EVALS.md](docs/EVALS.md): the eval suites, what each one scores and the bar it must clear.
- [docs/DEPLOY.md](docs/DEPLOY.md): run it, go live, and host the public demo on Vercel.

**Deep dives**

- [docs/NIST-CSF.md](docs/NIST-CSF.md): every NIST CSF 2.0 function mapped to the code that implements it.
- [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md): assets, trust boundaries, threats and mitigations.
- [docs/RAG.md](docs/RAG.md): Ask Atlas: what is indexed, hybrid retrieval, grounded answers, and its security review.
- [docs/CAREER-DESK.md](docs/CAREER-DESK.md): the Career desk: Scout, Analyst, Applications and Mentor, how they hand off, and how the Mentor is kept honest.
- [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md): Gmail, push, Siri capture, the morning job, applications from email, feeds, boards, calendar.
- [docs/MCP-BUILD.md](docs/MCP-BUILD.md): how the MCP server was built, step by step, with the decision log, the security model and how to explain it.
- [docs/CLAUDE-CONNECTOR.md](docs/CLAUDE-CONNECTOR.md): talk with Claude about the job search (voice included) through Atlas's read-only MCP connector; why the official `@modelcontextprotocol/server` SDK was chosen and Vercel's `mcp-handler` wrapper was not (it adds OpenTelemetry packages Atlas does not need).

## Every screen

<details>
<summary>The tabs, what each one gives you, and the agent behind it</summary>

Three desks in the sidebar (**Daily**, **Career**, **Build**), then System, Data, QA and Usage. On a phone the tabs are Today, Career, Build and More.

| Tab | What you get | Agent |
| --- | --- | --- |
| **Today** | The 9:00 AM and 2:00 PM briefs (a lighter one on Saturday, none on Sunday): the Hot List first, then calendar and week ahead, email, 9 stories, bills and the job search. Below: now / next, today's top three, people to reach, routines, time saved | Chief of Staff |
| **Growth** | **Daily mentoring** first: your Mentor's three reviews of the day (morning priority, midday check, evening review), each insight with the facts it rests on and Done / Not useful. Then the Analyst's market report for your roles, your skill gaps, your GitHub projects, and your LinkedIn text for review | Mentor, Analyst |
| **Career** | The job hunt, start to finish. **Good fits** first: a 👍 saves a job to **Jobs you want** (apply on their site with Atlas Autofill, then press **I applied** and it goes on the Pipeline); quiet applications are listed for a follow-up you write yourself. Save a job from LinkedIn, Indeed or Glassdoor by pasting it. Inside it: Target roles, Applications and the Job watchlist | Applications |
| **Market** | The tech job market from the Scout's postings: demand, pay and skills by role and place, each figure with its sample size, and how it has moved | Scout, Analyst |
| **Build** | The build cycle with a checklist per stage, a system design worksheet to answer before the code, and patterns worth naming, each with a real example in Atlas | – |
| **People** | Keeping in touch by text. **Share a thought or idea**: write it once, pick who gets it, and each person gets their own draft in your words. Keep-in-touch cadences and birthdays, a composer that drafts texts and emails (the AI model or an offline drafter) and hands them to Messages / Mail, contacts by circle. Atlas never sends: you do | Email |
| **Inbox** | Gmail sorted by rules into Needs a reply, FYI and Noise, tagged Job, Finance, Subscription or Store; one-click Archive, your tracked subscriptions' latest updates, and a declutter list you approve. Headers only, except job emails and emails from companies you applied to: the Applications bot reads their text by rules for the kind of answer it is (a rejection, an interview invite, an assessment, a request, an offer) or the role, and shows the sentence that decided it. No email text goes to an AI model unless you turn the model reader on in Settings (off by default; docs/SECURITY.md) | Email |
| **Ask Atlas** | Ask a question in plain words and get an answer from your own data with its sources: hybrid search (Postgres full-text + pgvector embeddings, fused), then Claude writes from the retrieved passages only, or the closest passages are shown when AI is off | Chief of Staff |
| **Plan** | Monday–Sunday load bars, a board grouped Overdue / Today / each day / Later / Backlog with status and priority pills, one-tap auto-planner, weekly goals, Sunday review | – |
| **Projects** | Side projects, ideas and things to learn, each with a next step and a review date. Active ones and those due for a look come back in the brief | Chief of Staff |
| **News** | AI, tech, U.S. politics and world news from the plan's sources (center and conservative), interleaved by source, with a 2-minute Claude digest | News |
| **Renewals** | Bills, registrations and documents. A heads-up inside the lead window, https links only, and monthly or yearly dates that roll forward when you mark them handled | Finance |
| **Your team** | The Chief of Staff, eight specialists, four of them the Career desk (Scout, Analyst, Applications, Mentor), and the QA bot that reviews them all, each with what it owns and never does, and minutes saved | – |
| **Applications** | The application tracker as a board (To submit, Applied, Replied, Interview, Offer, Rejected) with filters by type, role and date, applications logged automatically from your "thank you for applying" emails (plus a one-time Gmail catch-up), CSV export, and saved searches for sites with no public feed. **Heard back**: every answer from a company (a reply, an invite, an assessment, an offer, a rejection) in one feed with an unread count, and one push to your phone that opens that application, held between 9 PM and 7 AM | Career |
| **Mission Control** | Laid out for an iPad or laptop, and readable on a phone (under More), where each agent is one row you tap open: every agent's status with Run Now and Pause, the live activity feed, errors, cost today, connection health, the job pipeline and searchable brief history. An **AI judgment** card shows the model, its fallback, today's calls against the daily limit, and how each AI agent's last run went. A **Live map** toggle shows the orchestration lit up as agents work: the Daily and Career desks, the AI model and the four agents it judges for, and the sources outside Atlas. Select any box for what it reads, judges and writes; replay the last run; display mode for an iPad or second monitor. A **QA review** card holds the QA bot's weekly review of Atlas itself: ranked findings with evidence and a suggested fix, what got fixed since last week, and every check it ran | Chief of Staff |
| **Connectors** | Gmail, the morning push to your iPhone, Siri capture, calendar, Claude, feeds and boards: what is connected and what each one can do | – |
| **Settings** | Preferences, the outbound kill switch, integration health, the append-only audit trail, full data export, sign out everywhere | – |

</details>

## Principles

1. **Draft, don't act.** AI output is displayed, never executed. Sending happens in your own apps.
2. **Facts from data, prose from AI.** The brief and the plan are computed by tested rules; the model may only reword them. Ask Atlas answers only from passages it retrieved, and shows them.
3. **Works with no keys.** Every AI feature has an offline path. Every feed fails on its own.
4. **One owner, two factors.** Single-account sign-up, TOTP required, enforced in the database.
5. **Small blast radius.** Fixed outbound allowlist, read-only integrations, a kill switch, an append-only audit trail.

Built by [Tyler Clark](https://github.com/saltylvn).
