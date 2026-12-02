import type { IconName } from "./Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** In the phone's tab bar. The rest are reached from More. */
  mobile: boolean;
  /**
   * Not listed in the sidebar or on More. The page still exists and still belongs to its desk
   * (its color stripe, and links to it from elsewhere keep working).
   */
  hidden?: boolean;
  /** Off the tabs and the sidebar, but listed on More under its desk (owner's choice, 29 Nov 2026: Inbox, News). */
  onMore?: boolean;
}

// The Career Desk in the owner's order (29 Nov 2026): Market, Target Roles, Career Map, Resumes,
// Apply (the hub), Pipeline + Tracker, Growth, Setup. Aim first, then apply, then follow up.

/** The Career pages above Apply (the hub). */
export const CAREER_BEFORE_APPLY: readonly NavItem[] = [
  // The tech job market right now: demand, pay, levels and skills, from every U.S. tech posting the Scout reads.
  // First: the market tells you which roles to aim for (owner's order, 29 Nov 2026).
  { href: "/career/market", label: "Market", icon: "chart", mobile: false },
  // What you are aiming for: your top roles, what each is, and the gaps to close.
  { href: "/career/roles", label: "Target Roles", icon: "sparkle", mobile: false },
  { href: "/career/map", label: "Career Map", icon: "growth", mobile: false },
  // Where all your resumes live: one upload per target role, each scored against its role's postings (25 Nov 2026).
  { href: "/career/resumes", label: "Resumes", icon: "copy", mobile: false },
];

/**
 * The Career pages below Apply. Pipeline (every application as a list, docs/design-pipeline.md) and
 * Tracker (where every job stands, stage by stage, at /status) are one tab with a toggle between them.
 */
export const CAREER_AFTER_APPLY: readonly NavItem[] = [{ href: "/applications", label: "Pipeline + Tracker", icon: "jobs", mobile: false }];

/** Every Career page with its own tab, except Apply (the hub), Growth and Setup. */
export const CAREER: readonly NavItem[] = [...CAREER_BEFORE_APPLY, ...CAREER_AFTER_APPLY];

/**
 * Every desk ends with its Setup, under the gear: what you configure for that desk (owner's
 * layout, 25 Nov 2026). System's Setup is the Settings page: switches, connections, data and audit.
 */
const setup = (href: string): NavItem => ({ href, label: "Setup", icon: "settings", mobile: false });

/** What you set once for the Career Desk: your search, answers, resumes, target roles, watched boards. */
export const CAREER_SETUP: NavItem = setup("/career/setup");

/** The hub's own name in the Career pages. */
export const CAREER_HUB_LABEL = "Apply";

/** Older pages, each housed by one of the tabs: its tab is lit while you are on it. */
export const CAREER_HOUSED: Readonly<Record<string, string>> = { "/jobs": CAREER_SETUP.href, "/roles": CAREER_SETUP.href, "/status": "/applications" };

export const CAREER_HUB = "/career";

// ---- the desks (owner's layout, 24 Nov 2026) ----
//
// Atlas is laid out by desk, so it is clear which part of the system a page belongs to:
// the Daily Desk runs the day, the Career Desk runs the job hunt, Data holds the job-market
// data, System is how Atlas itself is built and set up, and QA checks Atlas's quality. Each desk has one
// color: its label, its active link and the stripe at the top of each of its pages use it.
// The sidebar, the phone's tab bar and the More page are all drawn from this list.

export type DeskId = "daily" | "career" | "build" | "system" | "data" | "qa" | "usage";

export interface Desk {
  id: DeskId;
  label: string;
  /** What the desk is for, in a few words. */
  job: string;
  /** The desk's color, a CSS color value. */
  color: string;
  items: readonly NavItem[];
}

export const DESKS: readonly Desk[] = [
  {
    id: "daily",
    label: "Daily Desk",
    job: "Runs your day",
    color: "var(--c-daily)",
    items: [
      // The Daily Desk's tabs (owner's order, 29 Nov 2026): Briefs, Growth, Calendar, Plan, People.
      // Briefs is today's page; the phone's main tab still says Today.
      { href: "/", label: "Briefs", icon: "today", mobile: true },
      // Growth moved here from the Career Desk (owner's choice, 29 Nov 2026): overall growth
      // mentoring and the Career Mentor's reviews, skills, gaps and build project.
      { href: "/growth", label: "Growth", icon: "growth", mobile: false },
      { href: "/calendar", label: "Calendar", icon: "clock", mobile: false },
      { href: "/plan", label: "Plan", icon: "plan", mobile: false },
      // Off the tabs (owner's choice, 29 Nov 2026): the pages, their data and every link to them are kept.
      { href: "/inbox", label: "Inbox", icon: "inbox", mobile: false, hidden: true, onMore: true },
      { href: "/news", label: "News", icon: "news", mobile: false, hidden: true, onMore: true },
      // Off the menu for now (owner's choice, 25 Nov 2026). The Finance bot still tracks renewals,
      // and the brief and Settings still link to the page.
      { href: "/renewals", label: "Renewals", icon: "clock", mobile: false, hidden: true },
      { href: "/people", label: "People", icon: "people", mobile: false },
      // Off the menu (owner's choice, 25 Nov 2026). The page and its data are kept.
      { href: "/projects", label: "Projects", icon: "bulb", mobile: false, hidden: true },
      setup("/daily/setup"),
    ],
  },
  {
    id: "career",
    label: "Career Desk",
    job: "Runs the job hunt",
    color: "var(--c-career)",
    items: [
      // The hub: good fits, today's five and the Apply Queue. On a phone it is the Career tab.
      ...CAREER_BEFORE_APPLY,
      { href: CAREER_HUB, label: CAREER_HUB_LABEL, icon: "jobs", mobile: true },
      ...CAREER_AFTER_APPLY,
      CAREER_SETUP,
    ],
  },
  {
    // Your right hand as an engineer, from planning to shipping (owner's design, 29 Nov 2026).
    // On a phone it is the third tab, where Ask Atlas used to be.
    id: "build",
    label: "Build Desk",
    job: "Plan, design, build and ship",
    color: "var(--c-build)",
    items: [
      // The build cycle (plan to review) with its checklists, the system-design worksheet and the patterns.
      { href: "/build", label: "Build", icon: "tool", mobile: true },
      { href: "/build/stack", label: "Stack", icon: "layers", mobile: false },
      { href: "/build/cli", label: "Command line", icon: "terminal", mobile: false },
      { href: "/build/python", label: "Python", icon: "code", mobile: false },
    ],
  },
  {
    id: "system",
    label: "System",
    job: "How Atlas is built and set up",
    color: "var(--c-system)",
    items: [
      { href: "/mission", label: "Mission Control", icon: "shield", mobile: false },
      { href: "/team", label: "Your team", icon: "team", mobile: false },
      { href: "/connectors", label: "Connectors", icon: "plug", mobile: false },
      setup("/settings"),
    ],
  },
  {
    id: "data",
    label: "Data",
    job: "The job-market data",
    color: "var(--c-data)",
    items: [
      // The job-market data: set it up one step at a time, with the Data Mentor beside you.
      { href: "/data", label: "Data Pipeline", icon: "flow", mobile: false },
      setup("/data/setup"),
    ],
  },
  {
    id: "qa",
    label: "QA",
    job: "Checks Atlas's quality",
    color: "var(--c-qa)",
    items: [
      // The QA bot's weekly review of Atlas, and what needs attention.
      { href: "/qa", label: "QA review", icon: "shield", mobile: false },
      // Each agent's golden set and the daily eval run.
      { href: "/evals", label: "Evals", icon: "check", mobile: false },
      setup("/qa/setup"),
    ],
  },
  {
    id: "usage",
    label: "Usage",
    job: "What Atlas's AI costs",
    color: "var(--c-usage)",
    items: [
      // AI calls against the daily limit, tokens and estimated cost by agent and model, and the budget.
      { href: "/usage", label: "AI usage", icon: "gauge", mobile: false },
      setup("/usage/setup"),
    ],
  },
];

/** A desk's pages as the sidebar and the phone's tabs list them: without the hidden ones. */
export const listed = (desk: Desk): readonly NavItem[] => desk.items.filter((i) => !i.hidden);

/** A desk's pages on More: its listed pages, and the ones kept off the tabs for More (Inbox, News), before Setup. */
export const onMore = (desk: Desk): readonly NavItem[] => {
  const shown = desk.items.filter((i) => !i.hidden || i.onMore);
  return [...shown.filter((i) => i.icon !== "settings"), ...shown.filter((i) => i.icon === "settings")];
};

/**
 * Ask Atlas sits above the desks, right under the logo (owner's layout, 25 Nov 2026): it searches
 * all of them, so it belongs to none. On a phone it is reached from More: Build took its tab (29 Nov 2026).
 */
export const ASK: NavItem = { href: "/ask", label: "Ask Atlas", icon: "sparkle", mobile: false };

/** Every page in the navigation: Ask Atlas, then desk by desk. */
export const NAV: readonly NavItem[] = [ASK, ...DESKS.flatMap((d) => d.items)];

/** A desk's Setup page: on a phone it is reached from More only (owner's rule, 29 Nov 2026); the sidebar keeps it. */
export const isSetup = (item: Pick<NavItem, "icon">): boolean => item.icon === "settings";

/** A desk's first page: where its main tab (phone) or its name (sidebar) takes you (owner's rule, 29 Nov 2026). */
export const firstPage = (desk: Desk): NavItem => listed(desk)[0]!;

/** The phone's main tabs: one per working desk, opening the desk's first page (Career opens on Market). Then More. */
export const PHONE_DESKS: readonly { desk: DeskId; label: string; icon: IconName }[] = [
  { desk: "daily", label: "Today", icon: "today" },
  { desk: "career", label: "Career", icon: "jobs" },
  { desk: "build", label: "Build", icon: "tool" },
];

/** The phone's tab bar items, each pointing at its desk's first page. */
export const PHONE_TABS: readonly (NavItem & { desk: DeskId })[] = PHONE_DESKS.map((t) => ({ ...firstPage(DESKS.find((d) => d.id === t.desk)!), label: t.label, icon: t.icon, mobile: true, desk: t.desk }));

const matches = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** True when `path` is one of the Career pages: the hub, its tabs, or an older page one of them houses. */
export function inCareer(path: string): boolean {
  return matches(path, CAREER_HUB) || CAREER.some((j) => matches(path, j.href)) || Object.keys(CAREER_HOUSED).some((old) => matches(path, old));
}

/**
 * True when `path` is this item's page. Apply (the Career hub) is lit on the hub and its resume
 * viewer only; each Career page is lit on its own pages and on the older pages it houses.
 */
export function isActive(path: string, href: string): boolean {
  if (href === CAREER_HUB) return path === CAREER_HUB || matches(path, `${CAREER_HUB}/resume`);
  const housed = Object.keys(CAREER_HOUSED).find((old) => matches(path, old));
  if (!(matches(path, href) || (housed !== undefined && CAREER_HOUSED[housed] === href))) return false;
  // A more specific page in the menu wins: /data/setup lights Setup, not Data Pipeline.
  return !NAV.some((n) => n.href.length > href.length && n.href.startsWith(`${href}/`) && matches(path, n.href));
}

/** The desk a page belongs to, or null for a page outside the navigation (More, sign-in). */
export function deskOf(path: string): Desk | null {
  if (inCareer(path)) return DESKS.find((d) => d.id === "career")!;
  return DESKS.find((d) => d.items.some((i) => isActive(path, i.href))) ?? null;
}
