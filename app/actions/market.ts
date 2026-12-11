"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { careerPrefs } from "@/lib/agents/career";
import { audit } from "@/lib/audit";
import { getContext, type Context } from "@/lib/context";
import { ladderRole } from "@/lib/domain/rolePaths";
import { MAX_PASTE, readManualJob, WORK_MODES } from "@/lib/domain/manualJob";
import { FAMILY_LABEL, SENIORITY_LABEL } from "@/lib/domain/techMarket";
import { MODULES, type ModuleId } from "@/lib/domain/marketResearch";
import { runMarketResearch } from "@/lib/agents/marketResearcher";
import { runPositioningMemo } from "@/lib/agents/positioningMemo";
import { memoTask, memoTaskOpen } from "@/lib/domain/positioningMemo";
import { rateLimit } from "@/lib/security/rateLimit";
import { firstIssue, formObject, localDay, type ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// Adding a LinkedIn job by hand (lib/domain/manualJob.ts). Atlas never opens LinkedIn: it reads the
// text you pasted. The link, if given, is kept as a reference only.

const Manual = z.object({
  title: z.string().trim().min(3, "Add the job title.").max(200),
  company: z.string().trim().max(160).default(""),
  location: z.string().trim().max(120).default(""),
  mode: z.enum(WORK_MODES),
  pay: z.string().trim().max(120).default(""),
  description: z.string().trim().min(1, "Paste the job description.").max(MAX_PASTE, "That is longer than a job description: paste only the description."),
  link: z.string().trim().max(600).default(""),
});

export interface ManualPreview {
  title: string;
  company: string;
  family: string;
  level: string;
  where: string;
  pay: string;
  years: string;
  skills: string[];
  certs: string[];
  role: string | null;
  linked: boolean;
}

async function read(ctx: Context, form: FormData) {
  const p = Manual.safeParse(formObject(form));
  if (!p.success) return { ok: false as const, error: firstIssue(p.error) };
  const r = readManualJob(p.data, ctx.today);
  if (!r.ok) return { ok: false as const, error: r.why };
  return { ok: true as const, ctx, posting: r.posting, input: p.data };
}

/** Reads the pasted job and shows what Atlas found, without saving anything. */
export async function previewManualJob(_prev: ActionResult<ManualPreview> | null, form: FormData): Promise<ActionResult<ManualPreview>> {
  if (publicDemo()) return demoRefusal();
  const r = await read(await getContext(), form);
  if (!r.ok) return r;
  const p = r.posting;
  const role = ladderRole(p.title, careerPrefs(r.ctx.settings).roles);
  const k = (n: number) => `$${Math.round(n / 1000)}k`;
  return {
    ok: true,
    data: {
      title: p.title,
      company: p.company,
      family: FAMILY_LABEL[p.family],
      level: SENIORITY_LABEL[p.seniority],
      where: `${p.mode === "onsite" ? "On-site" : p.mode === "hybrid" ? "Hybrid" : "Remote"}${p.region === "utah" ? " · Utah" : p.region === "global" ? " · open beyond the U.S." : " · U.S."}${p.states?.length ? ` (${p.states.slice(0, 4).join(", ")})` : ""}`,
      pay: p.payMin !== null && p.payMax !== null ? `${k(p.payMin)}${p.payMax !== p.payMin ? `–${k(p.payMax)}` : ""} a year` : "Not stated",
      years: p.yearsMin ? `${p.yearsMin}+ years` : "Not stated",
      skills: p.skills.slice(0, 12),
      certs: p.certs ?? [],
      role: role?.name ?? null,
      linked: !p.url.endsWith("/jobs/"),
    },
  };
}

/** Saves the pasted job into the market data, labeled as added by you from LinkedIn. */
export async function saveManualJob(form: FormData): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  if (!rateLimit("manual-job", 30, 60 * 60_000).allowed) return { ok: false, error: "Added a lot just now. Try again in a while." };
  const r = await read(await getContext(), form);
  if (!r.ok) return r;
  await r.ctx.store.techMarket.record([r.posting]);
  await audit(r.ctx.store, { actor: "owner", action: "market.manual-job", target: "linkedin", detail: `${r.posting.title} at ${r.posting.company}`.slice(0, 200), outcome: "success" });
  for (const path of ["/career/market", "/career/roles", "/career/map", "/career/resumes", "/growth"]) revalidatePath(path);
  return { ok: true, message: `Saved "${r.posting.title}" into your market data, labeled as added by you from LinkedIn.` };
}

// ---------------------------------------------------------------------------
// The Market Researcher (lib/domain/marketResearch.ts): which modules run, and Research now.

const Modules = z.array(z.enum(MODULES.map((m) => m.id) as [ModuleId, ...ModuleId[]])).max(MODULES.length);

/** Saves which research modules run each week. */
export async function setResearchModules(modules: string[]): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = Modules.safeParse([...new Set(modules)]);
  if (!p.success) return { ok: false, error: "Pick modules from the list." };
  const ctx = await getContext();
  const current = ctx.settings.marketResearch;
  await ctx.store.settings.update({ marketResearch: { ...(current ?? {}), modules: p.data } });
  await audit(ctx.store, { actor: "owner", action: "market.research.modules", target: "researcher", detail: p.data.join(", ") || "none", outcome: "success" });
  revalidatePath("/career/market");
  return { ok: true, message: p.data.length ? `Saved: ${p.data.length} module${p.data.length === 1 ? "" : "s"} run each Monday.` : "Saved: no modules run." };
}

/** Runs this week's research now (free news searches and rules). */
/** Write the positioning memo now (lib/agents/positioningMemo.ts): one model call at most, checked in code. */
export async function writeMemoNow(): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const ctx = await getContext();
  if (!rateLimit("positioning-memo", 3, 60 * 60_000).allowed) return { ok: false, error: "Wrote a memo a few times just now. Try again in a while." };
  const r = await runPositioningMemo(ctx, { trigger: "run-now", persist: ctx.store });
  revalidatePath("/career/market");
  return "missing" in r ? { ok: false, error: `The memo was not written: ${r.why}` } : { ok: true, message: r.memo.writer === "model" ? "Written and checked" : "Written by the rules" };
}

/**
 * Puts a memo's "Do this week" on the Plan as a task for today. The action text comes from the
 * saved memo, never from the browser; an open task with the same title is not added again.
 */
export async function memoToPlan(forDate: string): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = z.object({ forDate: localDay }).safeParse({ forDate });
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { store, settings, today } = await getContext();
  const memo = settings.positioningMemo?.memos.find((m) => m.forDate === p.data.forDate);
  if (!memo) return { ok: false, error: "That memo is no longer saved. Write a new one first." };
  const task = memoTask(memo, today);
  if (memoTaskOpen(await store.tasks.list(), task.title)) return { ok: true, message: "Already on your Plan" };
  await store.tasks.create(task);
  revalidatePath("/");
  revalidatePath("/plan");
  return { ok: true, message: "Added to today's Plan" };
}

export async function researchNow(): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const ctx = await getContext();
  if (!rateLimit("market-research", 4, 60 * 60_000).allowed) return { ok: false, error: "Researched a lot just now. Try again in a while." };
  const r = await runMarketResearch(ctx, { trigger: "run-now", persist: ctx.store });
  revalidatePath("/career/market");
  return "missing" in r ? { ok: false, error: `Research did not finish: ${r.why}` } : { ok: true, message: r.note };
}
