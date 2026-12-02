import "server-only";
import type { Context } from "@/lib/context";
import { careerPrefs } from "@/lib/agents/career";
import { loadMySkills } from "@/lib/agents/mySkills";
import type { StoredMarketReport, MarketGap } from "@/lib/domain/market";
import type { MySkills } from "@/lib/domain/mySkills";
import { addDays } from "@/lib/domain/dates";
import { fitRulesOf, type FitRulesT } from "@/lib/domain/fitRules";
import { stageOf, type CareerStage } from "@/lib/domain/levelPolicy";
import { decideRows, type DecideRow } from "@/lib/domain/marketDecide";
import { payPrefs, type PayPrefs } from "@/lib/domain/searchProfile";
import type { TargetRole } from "@/lib/domain/targetRoles";
import type { TechPosting } from "@/lib/domain/techMarket";
import type { Application, Approval, Contact, JobMatch, LocalDate } from "@/lib/domain/types";
import { recentTech } from "@/lib/marketData";

// The one loader for career data. Each agent, page and MCP tool used to read matches, postings,
// the market report and applications its own way, over windows of 14, 30, 35, 45 or 60 days, so
// two screens could disagree. Now they read here, over one set of windows; a consumer that wants
// a narrower window filters the loaded set (matchesSince, postingsSince) and never asks the store
// again. Each read that fails falls back to empty, so one bad read leaves the rest loaded.

/** Days of history, in one place: matches 45; postings 35; "active" (seen this week) postings 7. Applications are all. */
export const CAREER_WINDOWS = { matches: 45, postings: 35, active: 7 } as const;

export interface CareerContext {
  today: LocalDate;
  kits: Approval[];
  /** Matches shown in the last CAREER_WINDOWS.matches days. */
  matches: JobMatch[];
  /** Jobs you marked Perfect fit, however long ago. */
  perfect: JobMatch[];
  /** Postings seen in the last CAREER_WINDOWS.postings days; empty when loaded with { postings: false } (callers that never use them skip the read). */
  postings: TechPosting[];
  report: StoredMarketReport | null;
  applications: Application[];
  roles: TargetRole[];
  pay: PayPrefs;
  stage: CareerStage;
  rules: FitRulesT;
  /** Only when asked for ({ skills: true }): reading resumes and projects costs, and most consumers never use it. */
  mySkills: MySkills | null;
  /** One row per target role (the Market page's verdicts); empty without a report. */
  decided: DecideRow[];
  gaps: MarketGap[];
  /** Everyone in your contacts, for who you know at a company (lib/domain/referrals.ts). */
  contacts: Contact[];
  /** The reads that failed ("approvals", "matches", "perfect", "postings", "report", "applications", "contacts", "skills"); what they cover is empty above. */
  failed: string[];
}

export async function loadCareerContext(ctx: Pick<Context, "mode" | "userId" | "store" | "settings" | "today">, opts: { skills?: boolean; postings?: boolean } = {}): Promise<CareerContext> {
  const failed: string[] = [];
  // A failed read leaves its part empty and is named in `failed`, so a caller can say so instead of reporting "none".
  const soft = <T>(name: string, empty: T) => (): T => {
    failed.push(name);
    return empty;
  };
  const [kits, matches, perfect, postings, report, applications, contacts, mySkills] = await Promise.all([
    ctx.store.approvals.list().catch(soft<Approval[]>("approvals", [])),
    ctx.store.jobMatches.since(addDays(ctx.today, -CAREER_WINDOWS.matches)).catch(soft<JobMatch[]>("matches", [])),
    ctx.store.jobMatches.perfect().catch(soft<JobMatch[]>("perfect", [])),
    opts.postings === false ? Promise.resolve<TechPosting[]>([]) : recentTech(ctx, addDays(ctx.today, -CAREER_WINDOWS.postings)).catch(soft<TechPosting[]>("postings", [])),
    ctx.store.market.latestReport().catch(soft<StoredMarketReport | null>("report", null)),
    ctx.store.applications.list().catch(soft<Application[]>("applications", [])),
    ctx.store.contacts.list().catch(soft<Contact[]>("contacts", [])),
    opts.skills ? loadMySkills(ctx).catch(() => {
      failed.push("skills");
      const ticked = ctx.settings.careerSkills ?? [];
      return { have: ticked, evidence: new Map(), ticked } satisfies MySkills;
    }) : Promise.resolve(null),
  ]);
  const pay = payPrefs(ctx.settings);
  const roles = careerPrefs(ctx.settings).roles;
  const gaps = report?.report.gaps ?? [];
  return {
    today: ctx.today,
    kits,
    matches,
    perfect,
    postings,
    report,
    applications,
    roles,
    pay,
    stage: stageOf(ctx.settings),
    rules: fitRulesOf(ctx.settings),
    mySkills,
    decided: report ? decideRows({ today: ctx.today, roles: roles.map((r) => r.name), market: report.report.roles ?? [], gaps, targetSalary: pay.targetSalary, applications }) : [],
    gaps,
    contacts,
    failed,
  };
}

/** Matches shown in the last `days` days, taken from the loaded set (never above CAREER_WINDOWS.matches). */
export function matchesSince(c: CareerContext, days: number): JobMatch[] {
  const from = addDays(c.today, -days);
  return c.matches.filter((m) => m.shownOn >= from);
}

/** Postings seen in the last `days` days, taken from the loaded set (never above CAREER_WINDOWS.postings). */
export function postingsSince(c: CareerContext, days: number): TechPosting[] {
  const from = addDays(c.today, -days);
  return c.postings.filter((p) => p.lastSeen >= from);
}

/** The skills you have; empty when the context was loaded without { skills: true }. */
export function mySkillsOf(c: CareerContext): MySkills {
  return c.mySkills ?? { have: [], evidence: new Map(), ticked: [] };
}
