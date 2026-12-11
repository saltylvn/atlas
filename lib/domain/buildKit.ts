// The Build desk (owner's design, 29 Nov 2026): your right hand from planning to shipping.
// This file is the desk's content: the build cycle with its checklists, the system-design
// worksheet, the patterns, your default stack, and the command-line and Python references.
//
// Written into the repo and checked against each tool's official docs on the date in CHECKED;
// nothing is scraped or generated at run time. A test flags the content once it is older than
// STALE_DAYS, so it is checked again before it drifts. Pure: no I/O.

/** When this content was last checked against the official docs. */
export const CHECKED = "2026-11-29";
/** After this many days the content is due for a re-check (a test fails, on purpose). */
export const STALE_DAYS = 183;

// ---------------------------------------------------------------------------
// The build cycle: plan -> design -> build -> test -> ship -> review

export interface Stage {
  id: "plan" | "design" | "build" | "test" | "ship" | "review";
  label: string;
  /** What the stage is for, in one line. */
  goal: string;
  /** Done when every item is true. Taken from your own rules (CLAUDE.md, build methodology). */
  checklist: string[];
  /** The questions a senior engineer asks at this stage. */
  consider: string[];
  /** The habit worth keeping. */
  habit: string;
}

export const STAGES: readonly Stage[] = [
  {
    id: "plan",
    label: "Plan",
    goal: "Know what you are building, for whom, and what you are not building.",
    checklist: [
      "The problem in one sentence, and who has it",
      "What done looks like: 3 to 5 checks you could run",
      "A Not Doing list (no multi-user, nothing destructive without a confirmation, and so on)",
      "What already exists: a library, SDK, MCP server, Claude skill or reference repo",
      "Budget and limits: $0, free tiers, rate limits",
    ],
    consider: ["Is this a tool or a platform? Keep it a tool.", "What is the smallest version you would use tomorrow?", "What would make you stop or change course?"],
    habit: "Write the Not Doing list before the feature list.",
  },
  {
    id: "design",
    label: "Design",
    goal: "Choose the shape before the code: data, boundaries, failure.",
    checklist: [
      "The system-design worksheet filled in (Design kit, below)",
      "Data model and who may read or write each table (least privilege, RLS)",
      "One adapter per outside API; entry points stay thin",
      "For each key decision: the recommended option, one or two alternatives, the trade-off",
      "A decision log entry for anything hard to reverse",
    ],
    consider: ["What happens when the outside API is down, slow or returns garbage?", "Is every write idempotent if it is retried?", "Which decision would be expensive to undo?"],
    habit: "Name the pattern you are using, so the next reader knows the shape.",
  },
  {
    id: "build",
    label: "Build",
    goal: "Small, reviewable steps, each one working.",
    checklist: [
      "A branch per change; never push to main",
      "Pure logic first, with tests; I/O at the edges",
      "Validate every outside input with a schema (zod in TypeScript, pydantic in Python)",
      "Secrets in env vars only; never logged, never committed",
      "Commits that say why, not just what",
    ],
    consider: ["Can this change be split in two?", "Is there a library that already does this?", "Would a teammate understand this function from its name?"],
    habit: "Make it work, make it right, then make it fast, in that order.",
  },
  {
    id: "test",
    label: "Test",
    goal: "Prove it works, and that it fails safely.",
    checklist: [
      "Type check, lint and tests pass locally (npm run check)",
      "Tests for the logic and the adapters, with the outside API mocked",
      "One test for each failure you thought of in Design",
      "For an agent: a golden eval set, real failures included",
      "Tried at phone width (375px) and in dark mode",
    ],
    consider: ["What input would break this?", "Does the error tell the user how to fix it?", "Is anything flaky because of time or order?"],
    habit: "When a bug is found, write the test that would have caught it first.",
  },
  {
    id: "ship",
    label: "Ship",
    goal: "Into production, safely and reversibly.",
    checklist: [
      "A pull request with what changed, why, checks run and what was not verified",
      "CI green, and the preview deploy looked at",
      "Migrations reviewed; never run by hand on production",
      "Merged on your word; deploy confirmed live",
      "Errors and runs visible (Sentry, run history, traces)",
    ],
    consider: ["How do you roll this back?", "Who or what notices if it breaks tonight?", "Is anything customer-facing waiting for your approval?"],
    habit: "Say plainly what was verified and what was not.",
  },
  {
    id: "review",
    label: "Review",
    goal: "Learn from it, and show it.",
    checklist: [
      "Did it meet the done checks from Plan?",
      "A short post-mortem: what worked, what broke, what to change next time",
      "Docs and the decision log updated",
      "A proof-of-work write-up or screenshot (real screenshots only)",
      "The next small step, written down",
    ],
    consider: ["What would you do differently with what you know now?", "What did this teach you that a job posting asks for?", "Is there a follow-up worth its own task?"],
    habit: "Blameless post-mortems: the system failed, not the person.",
  },
];

// ---------------------------------------------------------------------------
// The system-design worksheet

export interface DesignSection {
  title: string;
  questions: string[];
}

export const DESIGN_WORKSHEET: readonly DesignSection[] = [
  { title: "Requirements", questions: ["Who uses it, and what are the 3 most important things they do?", "What must be true for it to count as working (functional requirements)?", "How fast, how available, how private must it be (non-functional requirements)?"] },
  { title: "Scale and cost", questions: ["How many users, requests a day, rows a month? Write the rough numbers.", "Which free-tier limit is closest (calls, storage, minutes)?", "What is the cost per run, and what stops a runaway?"] },
  { title: "Data", questions: ["What are the main records and how do they relate?", "Who owns each record, and who may read or write it?", "What must never be lost, and how is it backed up?"] },
  { title: "Interfaces", questions: ["What does each entry point accept (schema) and return?", "Which outside APIs are called, through which adapter?", "What is the contract between modules or agents (typed handoffs)?"] },
  { title: "Failure", questions: ["What happens on a timeout, a 429, a 500, a malformed reply?", "Are retries safe (idempotent)? What is the retry limit?", "What does the user see when it fails, and how do they fix it?"] },
  { title: "Security", questions: ["Least privilege: what is the smallest set of permissions each part needs?", "Where do secrets live, and are they ever logged?", "What untrusted input reaches a model or a query (prompt injection, SQL)?"] },
  { title: "Observability", questions: ["How will you know it ran, and what it did?", "What is traced: run, step, tool, duration, error summary?", "What alert would you want at 2 AM, and which can wait?"] },
  { title: "Trade-offs", questions: ["For each big choice: recommended option, alternatives, why this one?", "Which choices are reversible, and which are not?", "What did you choose not to build, and why?"] },
];

// ---------------------------------------------------------------------------
// Patterns worth naming

export interface Pattern {
  name: string;
  what: string;
  when: string;
  /** Where Atlas uses it, so the idea has a real example. */
  example: string;
}

export const PATTERNS: readonly Pattern[] = [
  { name: "Adapter (ports and adapters, hexagonal)", what: "One module wraps each outside API behind your own interface.", when: "Any external service you might swap, mock or rate-limit.", example: "lib/integrations/notion.ts: the only file that talks to Notion." },
  { name: "Idempotency key", what: "A unique key per operation, so a retry does the work once.", when: "Anything that writes, charges or sends and may be retried.", example: "Queued jobs: the database allows one apply kit per job." },
  { name: "Orchestrator-worker", what: "One coordinator hands narrow tasks to specialist workers.", when: "Multi-step work where each step needs different tools.", example: "The Chief of Staff asks the Email, Calendar and Applications bots in turn." },
  { name: "Evaluator loop", what: "Draft, critique against a checklist, refine; stop at a limit.", when: "Advice or text that must meet a bar before anyone sees it.", example: "The Career Mentor's advice is graded by rules and rewritten once when weak." },
  { name: "Retrieval-augmented generation (RAG)", what: "Search your own material first, then let the model answer from it.", when: "Answers that must cite your data, not the model's memory.", example: "Ask Atlas: keyword and meaning search, then an answer with sources." },
  { name: "Circuit breaker and kill switch", what: "Stop calling something that keeps failing, or stop everything at once.", when: "Agents, paid APIs, anything that can loop or run up a bill.", example: "Pause in Mission Control; the daily AI-call limit." },
  { name: "Thin entry point", what: "Routes and actions validate input and call one runner; no logic inside.", when: "Every page, route and server action.", example: "app/actions/*: zod, then a function in lib/." },
  { name: "Pure core, I/O at the edges", what: "Decisions in pure functions; fetching and saving around them.", when: "Any logic worth testing without a network.", example: "lib/domain/: no I/O, all tested in test/." },
  { name: "Schema at the boundary", what: "Parse every outside input with a schema before trusting it.", when: "API replies, webhooks, form posts, model output.", example: "zod on every server action and every model reply." },
  { name: "Snapshot and diff", what: "Store a dated copy each run and show what changed.", when: "Reports people check weekly.", example: "The Career Map keeps one snapshot a week and lists the changes." },
];

// ---------------------------------------------------------------------------
// Your default stack (global CLAUDE.md), with why, when not, and the alternative

export interface StackItem {
  layer: string;
  pick: string;
  why: string;
  whenNot: string;
  alternative: string;
  docs: string;
}

export const STACK: readonly StackItem[] = [
  { layer: "Language", pick: "TypeScript (strict)", why: "One language front to back; the compiler catches whole classes of bugs.", whenNot: "Data or ML scripts, where Python's libraries are clearly better.", alternative: "Python", docs: "https://www.typescriptlang.org/docs/" },
  { layer: "Framework", pick: "Next.js (App Router)", why: "Pages, API routes and server actions in one app, deployed as one unit.", whenNot: "A pure API with no UI, or a long-running worker.", alternative: "Hono or FastAPI for a plain API", docs: "https://nextjs.org/docs" },
  { layer: "Hosting", pick: "Vercel", why: "A preview per branch, production on main, zero config for Next.js.", whenNot: "Always-on processes or heavy compute.", alternative: "A container host", docs: "https://vercel.com/docs" },
  { layer: "Database", pick: "Neon Postgres, pgvector for embeddings", why: "Plain Postgres with branches per preview; embeddings in the same database.", whenNot: "When you also want auth, storage and row-level security bundled (Atlas uses Supabase for that).", alternative: "Supabase", docs: "https://neon.com/docs" },
  { layer: "Validation", pick: "zod", why: "One schema gives runtime checks and TypeScript types.", whenNot: "Python: use pydantic.", alternative: "valibot", docs: "https://zod.dev/" },
  { layer: "Styling", pick: "Tailwind CSS v4, the Atlas look", why: "Tokens as CSS variables, utility classes, consistent light and dark.", whenNot: "A component library is mandated.", alternative: "CSS modules", docs: "https://tailwindcss.com/docs" },
  { layer: "Background jobs", pick: "Inngest", why: "Durable steps, retries and cron, with a run history you can trace.", whenNot: "A single nightly script (a cron route is enough).", alternative: "Vercel cron routes", docs: "https://www.inngest.com/docs" },
  { layer: "Auth", pick: "Better Auth", why: "Open source, runs in your app, your database.", whenNot: "You already use a platform's auth (Supabase Auth in Atlas).", alternative: "Supabase Auth", docs: "https://www.better-auth.com/docs" },
  { layer: "AI model", pick: "Gemini free tier, through one adapter", why: "$0 to start; the adapter lets you switch by config.", whenNot: "Scale or quality needs justify a paid model (your approval first).", alternative: "Claude API", docs: "https://ai.google.dev/gemini-api/docs" },
  { layer: "Web reading", pick: "Firecrawl", why: "Clean page text with a free monthly quota.", whenNot: "Sites that need a login or clicks.", alternative: "A hosted headless browser, low frequency only", docs: "https://docs.firecrawl.dev" },
  { layer: "Tests", pick: "Vitest", why: "Fast, TypeScript-native, Jest-compatible.", whenNot: "Browser flows end to end.", alternative: "Playwright for end to end", docs: "https://vitest.dev/guide/" },
  { layer: "CI", pick: "GitHub Actions", why: "Type check, lint and tests on every pull request.", whenNot: "Minutes run out (run the same steps locally with a pre-push hook).", alternative: "A local pre-push gate", docs: "https://docs.github.com/en/actions" },
  { layer: "Errors", pick: "Sentry", why: "Errors with stack traces and the release that caused them.", whenNot: "A tiny script: logs are enough.", alternative: "Vercel runtime logs", docs: "https://docs.sentry.io" },
];

// ---------------------------------------------------------------------------
// Command-line reference

export interface Command {
  cmd: string;
  does: string;
  /** A warning when the command is hard to undo. */
  careful?: string;
}

export interface CommandGroup {
  id: string;
  tool: string;
  what: string;
  docs: string;
  commands: Command[];
}

export const CLI: readonly CommandGroup[] = [
  {
    id: "shell",
    tool: "Shell (zsh on macOS)",
    what: "Moving around, finding things, and reading output.",
    docs: "https://zsh.sourceforge.io/Doc/",
    commands: [
      { cmd: "pwd", does: "Print the folder you are in." },
      { cmd: "ls -la", does: "List every file, hidden ones too, with details." },
      { cmd: "cd ~/engineering-projects", does: "Go to a folder (~ is your home folder; cd - goes back)." },
      { cmd: "mkdir -p src/lib", does: "Make a folder, and any missing parents." },
      { cmd: "grep -rn \"TODO\" src", does: "Find text in every file under a folder, with line numbers." },
      { cmd: "find . -name \"*.ts\" -not -path \"./node_modules/*\"", does: "Find files by name." },
      { cmd: "which node", does: "Show which program runs when you type a command." },
      { cmd: "echo $PATH", does: "Show where the shell looks for programs." },
      { cmd: "lsof -i :3000", does: "Show what is using a port (then kill <PID> to stop it)." },
      { cmd: "curl -s https://api.github.com/zen", does: "Make an HTTP request from the terminal." },
      { cmd: "history | grep git", does: "Search the commands you ran (or press Ctrl-R)." },
      { cmd: "rm -i file.txt", does: "Delete a file, asking first.", careful: "rm has no trash: deleted is gone. Never run rm -rf on a path you have not read twice." },
    ],
  },
  {
    id: "git",
    tool: "git",
    what: "Version control: branches, commits and history.",
    docs: "https://git-scm.com/docs",
    commands: [
      { cmd: "git status", does: "What changed, and what is staged." },
      { cmd: "git switch -c feature/name", does: "Make a branch and move to it." },
      { cmd: "git add -p", does: "Stage changes piece by piece, reading each one." },
      { cmd: "git commit -m \"Say why, not just what\"", does: "Save the staged changes." },
      { cmd: "git push -u origin feature/name", does: "Send the branch to GitHub and track it." },
      { cmd: "git pull --rebase", does: "Get new commits and replay yours on top." },
      { cmd: "git log --oneline --graph -20", does: "The last 20 commits as a graph." },
      { cmd: "git diff --staged", does: "Exactly what the next commit will contain." },
      { cmd: "git restore file.ts", does: "Throw away unstaged edits to one file.", careful: "The edits are gone for good." },
      { cmd: "git revert <sha>", does: "Undo a commit with a new commit (safe on shared branches)." },
      { cmd: "git worktree add ../app-fix -b fix/x", does: "A second checkout of the repo, on its own branch." },
      { cmd: "git push --force-with-lease", does: "Overwrite your own branch after a rebase, only if no one else pushed.", careful: "Never on main." },
    ],
  },
  {
    id: "gh",
    tool: "GitHub CLI (gh)",
    what: "Pull requests, checks and issues without the browser.",
    docs: "https://cli.github.com/manual/",
    commands: [
      { cmd: "gh auth login", does: "Sign the CLI in to GitHub." },
      { cmd: "gh pr create --fill", does: "Open a pull request from the current branch." },
      { cmd: "gh pr checks", does: "The CI status of the current branch's pull request." },
      { cmd: "gh pr view --web", does: "Open the pull request in the browser." },
      { cmd: "gh pr merge --squash --delete-branch", does: "Squash-merge and delete the branch.", careful: "Merging ships to production when main deploys." },
      { cmd: "gh run view --log-failed", does: "Only the failing steps of a CI run." },
      { cmd: "gh issue create", does: "Open an issue." },
    ],
  },
  {
    id: "npm",
    tool: "npm and npx",
    what: "Node packages and project scripts.",
    docs: "https://docs.npmjs.com/cli",
    commands: [
      { cmd: "npm ci", does: "Install exactly what package-lock.json says (CI and fresh clones)." },
      { cmd: "npm install zod", does: "Add a package and save it to package.json." },
      { cmd: "npm run dev", does: "Run the dev script (here: the app with hot reload)." },
      { cmd: "npm run check", does: "Atlas: lint, type check and tests in one go." },
      { cmd: "npm outdated", does: "Which packages have newer versions." },
      { cmd: "npm view next version", does: "The latest published version of a package." },
      { cmd: "npm audit", does: "Known vulnerabilities in your dependencies." },
      { cmd: "npx tsc --noEmit", does: "Type check without building." },
    ],
  },
  {
    id: "vercel",
    tool: "Vercel CLI",
    what: "Env vars, deploys and logs. Install with npm i -g vercel.",
    docs: "https://vercel.com/docs/cli",
    commands: [
      { cmd: "vercel link", does: "Connect this folder to its Vercel project." },
      { cmd: "vercel env pull .env.local", does: "Copy the project's development env vars into a local file.", careful: "The file holds secrets: it must stay in .gitignore." },
      { cmd: "vercel env ls", does: "List env var names per environment (values stay hidden)." },
      { cmd: "vercel deploy", does: "A preview deploy of the current folder." },
      { cmd: "vercel logs <deployment-url>", does: "Runtime logs of a deployment." },
    ],
  },
  {
    id: "supabase",
    tool: "Supabase CLI",
    what: "Local database, migrations and generated types.",
    docs: "https://supabase.com/docs/reference/cli/introduction",
    commands: [
      { cmd: "supabase start", does: "Run the whole stack locally (needs Docker)." },
      { cmd: "supabase migration new add_notes", does: "A new, empty, timestamped migration file." },
      { cmd: "supabase db reset", does: "Rebuild the local database from the migrations.", careful: "Local only: it wipes the local data." },
      { cmd: "supabase gen types typescript --local", does: "TypeScript types from the local schema." },
      { cmd: "supabase db push", does: "Apply migrations to the linked project.", careful: "That is production unless you linked a branch. In Atlas, merging applies migrations; never push by hand." },
    ],
  },
  {
    id: "python",
    tool: "Python tooling",
    what: "Virtual environments, packages and tests.",
    docs: "https://docs.python.org/3/library/venv.html",
    commands: [
      { cmd: "python3 -m venv .venv", does: "Make a virtual environment in .venv." },
      { cmd: "source .venv/bin/activate", does: "Use it in this terminal (deactivate to leave)." },
      { cmd: "pip install -r requirements.txt", does: "Install the project's packages." },
      { cmd: "uv init && uv add httpx", does: "uv: a fast project manager; make a project and add a package." },
      { cmd: "uv run main.py", does: "uv: run with the project's environment, made if missing." },
      { cmd: "python -m pytest -q", does: "Run the tests quietly." },
      { cmd: "ruff check . && ruff format .", does: "Lint and format (install ruff first)." },
    ],
  },
];

// ---------------------------------------------------------------------------
// Python fundamentals, for early-career work

export interface Lesson {
  id: string;
  title: string;
  idea: string;
  code: string;
  /** The mistake people make first. */
  watch: string;
  docs: string;
}

export const PYTHON: readonly Lesson[] = [
  {
    id: "values",
    title: "Values, types and f-strings",
    idea: "Every value has a type: int, float, str, bool, None. f-strings put values into text.",
    code: 'name = "Atlas"\nroles = 6\nprint(f"{name} tracks {roles} roles")\nprint(type(roles))  # <class \'int\'>',
    watch: '0.1 + 0.2 is not exactly 0.3: use round() or decimal.Decimal for money.',
    docs: "https://docs.python.org/3/tutorial/introduction.html",
  },
  {
    id: "collections",
    title: "Lists, dicts, sets and tuples",
    idea: "list: ordered and changeable. dict: key to value. set: unique items. tuple: a fixed group.",
    code: 'skills = ["Python", "SQL"]\nskills.append("APIs")\npay = {"junior": 95_000, "senior": 150_000}\nprint(pay.get("mid", "not stated"))\nunique = set(["a", "b", "a"])  # {"a", "b"}',
    watch: "Never use a list or dict as a default argument: it is shared between calls.",
    docs: "https://docs.python.org/3/tutorial/datastructures.html",
  },
  {
    id: "flow",
    title: "if, for, while",
    idea: "Indentation is the block. for walks any iterable; enumerate gives the index too.",
    code: 'for i, skill in enumerate(skills, start=1):\n    if skill == "SQL":\n        continue\n    print(i, skill)',
    watch: "Use == to compare values and is only for None (x is None).",
    docs: "https://docs.python.org/3/tutorial/controlflow.html",
  },
  {
    id: "functions",
    title: "Functions and type hints",
    idea: "def names a reusable step. Type hints document inputs and outputs; tools check them.",
    code: 'def median(xs: list[float]) -> float | None:\n    if not xs:\n        return None\n    s = sorted(xs)\n    m = len(s) // 2\n    return s[m] if len(s) % 2 else (s[m - 1] + s[m]) / 2',
    watch: "Hints are not checked at run time: run mypy or pyright to check them.",
    docs: "https://docs.python.org/3/library/typing.html",
  },
  {
    id: "comprehensions",
    title: "Comprehensions",
    idea: "Build a list or dict from another in one readable line.",
    code: 'senior = [p for p in postings if p["level"] == "senior"]\nby_title = {p["title"]: p["pay"] for p in postings}',
    watch: "If it needs more than one if, write a normal loop: readability wins.",
    docs: "https://docs.python.org/3/tutorial/datastructures.html#list-comprehensions",
  },
  {
    id: "classes",
    title: "Classes and dataclasses",
    idea: "A dataclass is a class for holding data, with __init__ and __repr__ written for you.",
    code: 'from dataclasses import dataclass\n\n@dataclass(frozen=True)\nclass Posting:\n    title: str\n    pay: int | None = None\n\np = Posting("Solutions Engineer", 140_000)',
    watch: "frozen=True makes it read-only: safer to pass around.",
    docs: "https://docs.python.org/3/library/dataclasses.html",
  },
  {
    id: "errors",
    title: "Errors: try, except, raise",
    idea: "Catch only the errors you expect and can handle; let the rest surface.",
    code: 'try:\n    data = json.loads(text)\nexcept json.JSONDecodeError as err:\n    raise ValueError(f"Bad reply at line {err.lineno}") from err',
    watch: "A bare except: hides bugs. Name the exception.",
    docs: "https://docs.python.org/3/tutorial/errors.html",
  },
  {
    id: "files",
    title: "Files and JSON",
    idea: "with closes the file for you, even on an error. json reads and writes JSON.",
    code: 'import json\nfrom pathlib import Path\n\nrows = json.loads(Path("jobs.json").read_text())\nPath("out.json").write_text(json.dumps(rows, indent=2))',
    watch: "Use pathlib.Path instead of joining path strings by hand.",
    docs: "https://docs.python.org/3/tutorial/inputoutput.html",
  },
  {
    id: "modules",
    title: "Modules and __main__",
    idea: "Each file is a module. Code under the __main__ check runs only when the file is run directly.",
    code: 'def main() -> None:\n    print("running")\n\nif __name__ == "__main__":\n    main()',
    watch: "Do not name your file after a standard module (json.py breaks import json).",
    docs: "https://docs.python.org/3/tutorial/modules.html",
  },
  {
    id: "http",
    title: "Calling an API",
    idea: "httpx (or requests) calls an API; always set a timeout and check the status.",
    code: 'import httpx\n\nr = httpx.get("https://api.github.com/zen", timeout=10)\nr.raise_for_status()\nprint(r.text)',
    watch: "Keep keys in environment variables (os.environ), never in the code.",
    docs: "https://www.python-httpx.org/quickstart/",
  },
  {
    id: "tests",
    title: "Testing with pytest",
    idea: "A test is a function named test_*; assert states what must be true.",
    code: 'from stats import median\n\ndef test_median_even():\n    assert median([1, 3, 2, 4]) == 2.5\n\ndef test_median_empty():\n    assert median([]) is None',
    watch: "Test the edge cases first: empty, one item, bad input.",
    docs: "https://docs.pytest.org/en/stable/getting-started.html",
  },
  {
    id: "venv",
    title: "Virtual environments",
    idea: "One environment per project, so package versions never clash.",
    code: "python3 -m venv .venv\nsource .venv/bin/activate\npip install httpx pytest\npip freeze > requirements.txt",
    watch: "Add .venv to .gitignore; commit requirements.txt (or pyproject.toml), not the environment.",
    docs: "https://docs.python.org/3/library/venv.html",
  },
];

/** Every docs link on the desk, for the test that keeps them https and official. */
export function allDocs(): string[] {
  return [...STACK.map((s) => s.docs), ...CLI.map((c) => c.docs), ...PYTHON.map((p) => p.docs)];
}

/** Days since the content was checked, from a local date (YYYY-MM-DD). */
export function daysSinceChecked(today: string): number {
  return Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${CHECKED}T00:00:00Z`)) / 86_400_000);
}
