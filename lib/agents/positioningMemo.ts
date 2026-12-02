import { loadCareerContext, mySkillsOf } from "@/lib/agents/careerContext";
import { loadTopTen } from "@/lib/agents/topTen";
import "server-only";
import { randomUUID } from "node:crypto";
import { audit } from "@/lib/audit";
import { takeAiCall } from "@/lib/ai/budget";
import { aiName, structuredWithin, whyNoAnswer } from "@/lib/ai/model";
import type { Usage } from "@/lib/ai/models";
import { memoTask } from "@/lib/ai/prompts";
import type { Context } from "@/lib/context";
import type { Store } from "@/lib/data/store";
import type { AgentMissing } from "@/lib/domain/chiefOfStaff";
import { certValue, familyOdds } from "@/lib/domain/itPositioning";
import { activeInView } from "@/lib/domain/marketSnapshot";
import { checkMemo, keepMemos, memoFacts, MemoOut, memoFromDraft, memoSaltLake, rulesMemo, type Memo, type MemoInput } from "@/lib/domain/positioningMemo";
import type { AgentRunEvent } from "@/lib/domain/types";
import { sendToAll } from "@/lib/push";
import { isPaused, logRun, NO_MODEL } from "./log";
import { tracer } from "./trace";

// The weekly positioning memo (lib/domain/positioningMemo.ts), written by the market lead (the
// Analyst) on Monday evenings after the Market Researcher, or when you press Write now on Market.
// Rules gather the facts; one model call words them; code checks the wording. A draft that fails
// the check is set aside and the rules' memo is shown. It sends one notification to your own
// devices when a memo is ready (live mode, kill switch off). Nothing else leaves the app.

export const MEMO_TASK = "Weekly positioning memo";
/** How long the one model call may take. */
const MEMO_WAIT_MS = 25_000;

export async function runPositioningMemo(ctx: Context, opts: { trigger: AgentRunEvent["trigger"]; persist: Store }): Promise<{ memo: Memo } | AgentMissing> {
  const agent = "analyst" as const;
  const runId = randomUUID();
  if (await isPaused(ctx, agent)) {
    await logRun(ctx, { runId, agent, task: MEMO_TASK, status: "skipped", trigger: opts.trigger, detail: "Paused in Mission Control", ...NO_MODEL });
    return { missing: "skipped", why: "the Analyst is paused in Mission Control" };
  }
  await logRun(ctx, { runId, agent, task: MEMO_TASK, status: "started", trigger: opts.trigger, detail: "", ...NO_MODEL });
  const t = tracer();
  let usage: Usage | null = null;
  try {
    const c = await t.step(
      "Read the week's postings, market report and applications",
      () => loadCareerContext(ctx, { skills: true }),
      (x) => `${x.postings.length} postings, ${x.report ? `report of ${x.report.forDate}` : "no report"}, ${x.applications.length} applications`,
    );
    const { postings, pay, stage } = c;
    const mine = mySkillsOf(c).have;
    const input: MemoInput = {
      today: ctx.today,
      target: pay.targetSalary,
      odds: familyOdds({ postings, mySkills: mine, today: ctx.today, maxYears: pay.maxYears, target: pay.targetSalary, stage: stage }),
      certs: certValue(postings, ctx.today, pay.maxYears, pay.targetSalary, undefined, stage).certs,
      decided: c.decided,
      // Openings only in your target roles; the area's count and share from every Utah job.
      saltLake: memoSaltLake(activeInView(postings, ctx.today, "utah-all"), c.roles, pay.maxYears, pay.targetSalary, stage),
      signals: ctx.settings.marketResearch?.signals ?? [],
      gaps: c.gaps,
      // The memo's openings and its action come from the Top 10, the same list Apply shows.
      top: (await loadTopTen(ctx, c).catch(() => null))?.jobs,
    };
    const f = memoFacts(input);
    t.note("Gather the facts", `${f.facts.length} facts, ${f.signals.length} signals offered`);

    let memo = rulesMemo(input);
    const gate = await takeAiCall(ctx.store, ctx.settings, "positioning-memo");
    if (!gate.allowed) t.note("Word the memo", `rules memo: ${gate.why}`);
    else {
      const res = await t.step("Word the memo", () => structuredWithin(MEMO_WAIT_MS, MemoOut, memoTask(), JSON.stringify({ facts: f.facts, signals: f.signals.map((s, i) => ({ number: i, about: s.about, headline: s.text, source: s.source, date: s.at })) })), (r) => (r.ok ? `drafted by ${aiName()}` : `rules memo (${whyNoAnswer(r)})`));
      usage = res.usage ?? null;
      if (res.ok) {
        const failed = checkMemo(res.value, f);
        if (failed.length === 0) memo = memoFromDraft(res.value, f, ctx.today);
        else {
          memo = { ...memo, failed };
          t.note("Check the draft", `set aside: ${failed.join("; ")}`, false);
        }
      }
    }

    const memos = keepMemos(ctx.settings.positioningMemo?.memos ?? [], memo);
    const note = `${memo.writer === "model" ? "Written by the AI, checked" : "Written by the rules"}${memo.failed ? ` (the AI draft failed: ${memo.failed[0]})` : ""}`;
    await t.step("Save the memo", () => opts.persist.settings.update({ positioningMemo: { memos, last: { at: new Date().toISOString(), note } } }), () => note);
    if (ctx.settings.outboundEnabled && ctx.mode === "live") {
      await sendToAll(opts.persist, { title: "Your positioning memo is ready", body: memo.aim.slice(0, 140), url: "/career/market#memo" }).catch(() => undefined);
    }
    await audit(opts.persist, { actor: "system", action: "market.memo.write", target: memo.forDate, detail: note.slice(0, 200), outcome: "success" });
    await logRun(ctx, { runId, agent, task: MEMO_TASK, status: "succeeded", trigger: opts.trigger, detail: note, ...(usage ? { model: usage.model, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costUsd: usage.costUsd } : NO_MODEL), ...t.finish() });
    return { memo };
  } catch (err) {
    const why = (err as Error).message?.slice(0, 200) || "unknown error";
    await logRun(ctx, { runId, agent, task: MEMO_TASK, status: "failed", trigger: opts.trigger, detail: why, ...NO_MODEL, ...t.finish() });
    return { missing: "failed", why };
  }
}
