import "server-only";
import { randomUUID } from "node:crypto";
import type { Context } from "@/lib/context";
import type { Store } from "@/lib/data/store";
import type { AgentMissing } from "@/lib/domain/chiefOfStaff";
import { addDays } from "@/lib/domain/dates";
import { companiesToResearch, DEFAULT_MODULES, newsQueries, newsSignals, newTitles, payShifts, rankSignals, type Signal } from "@/lib/domain/marketResearch";
import type { AgentRunEvent } from "@/lib/domain/types";
import { searchNews } from "@/lib/integrations/news";
import { careerPrefs } from "./career";
import { isPaused, logRun, NO_MODEL } from "./log";
import { tracer } from "./trace";

// The Market Researcher (lib/domain/marketResearch.ts): the second market bot. Once a week (Monday's
// evening run, or Research now on Market) it runs the modules you chose: free Google News searches
// about your companies, roles and places, and rules over the jobs the Scout collected. It writes the
// week's signals to Settings for Market and the market lead. Read-only everywhere; no model, $0.
// It runs in the Scout's lane in the activity log until it has a desk of its own.

export const RESEARCH_TASK = "Market Researcher: weekly research";

export async function runMarketResearch(ctx: Context, opts: { trigger: AgentRunEvent["trigger"]; persist: Store }): Promise<{ signals: Signal[]; note: string } | AgentMissing> {
  const agent = "scout" as const;
  const runId = randomUUID();
  if (await isPaused(ctx, agent)) {
    await logRun(ctx, { runId, agent, task: RESEARCH_TASK, status: "skipped", trigger: opts.trigger, detail: "Paused in Mission Control", ...NO_MODEL });
    return { missing: "skipped", why: "the Scout is paused in Mission Control" };
  }
  await logRun(ctx, { runId, agent, task: RESEARCH_TASK, status: "started", trigger: opts.trigger, detail: "", ...NO_MODEL });
  const t = tracer();
  try {
    const modules = ctx.settings.marketResearch?.modules ?? DEFAULT_MODULES;
    const roles = careerPrefs(ctx.settings).roles;
    const [postings, watches] = await Promise.all([ctx.store.techMarket.since(addDays(ctx.today, -35)).catch(() => []), ctx.store.watches.list().catch(() => [])]);
    const companies = companiesToResearch(
      watches.map((w) => w.company),
      postings,
      roles,
      ctx.today,
    );
    const queries = newsQueries(modules, companies, roles);
    // One search at a time, so a slow feed never stacks up requests.
    const results: { module: (typeof queries)[number]["module"]; about: string; items: Awaited<ReturnType<typeof searchNews>> }[] = [];
    let failed = 0;
    for (const q of queries) {
      const items = await searchNews(q.q).catch(() => null);
      if (items) results.push({ module: q.module, about: q.about, items });
      else failed++;
    }
    t.note("News searches", `${queries.length} searches (${failed} failed) about ${companies.length} companies and ${roles.length} roles`, failed < queries.length || queries.length === 0);
    const signals = rankSignals([
      ...newsSignals(results),
      ...(modules.includes("new-titles") ? newTitles(postings, roles, ctx.today) : []),
      ...(modules.includes("pay-shifts") ? payShifts(postings, roles, ctx.today) : []),
    ]);
    const note = `${signals.length} signals from ${modules.length} module${modules.length === 1 ? "" : "s"}${failed ? `; ${failed} search${failed === 1 ? "" : "es"} failed` : ""}`;
    await t.step("Save this week's signals", () => opts.persist.settings.update({ marketResearch: { modules, last: { at: new Date().toISOString(), note }, signals } }), () => note);
    await logRun(ctx, { runId, agent, task: RESEARCH_TASK, status: "succeeded", trigger: opts.trigger, detail: note, ...NO_MODEL, ...t.finish() });
    return { signals, note };
  } catch (err) {
    const why = (err as Error).message?.slice(0, 200) || "unknown error";
    await logRun(ctx, { runId, agent, task: RESEARCH_TASK, status: "failed", trigger: opts.trigger, detail: why, ...NO_MODEL, ...t.finish() });
    return { missing: "failed", why };
  }
}
