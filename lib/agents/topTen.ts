// Loads the Top 10 (lib/domain/topTen.ts) from the store: the one list Apply, the night shift, the
// MCP apply_queue tool, the memo and the Mentor read, so they never disagree.

import type { Context } from "@/lib/context";
import { CAREER_WINDOWS, loadCareerContext, postingsSince, type CareerContext } from "@/lib/agents/careerContext";
import { topTen } from "@/lib/domain/topTen";
import { notesFromAnswer, notesRunId } from "@/lib/domain/topTenNotes";

/** Pass the context when the caller already loaded one, so nothing is read twice. */
export async function loadTopTen(ctx: Pick<Context, "mode" | "userId" | "store" | "settings" | "today">, loaded?: CareerContext) {
  const c = loaded ?? (await loadCareerContext(ctx));
  return topTen({
    kits: c.kits,
    matches: c.matches,
    perfect: new Set(c.perfect.map((m) => m.id)),
    postings: postingsSince(c, CAREER_WINDOWS.active),
    roles: c.roles,
    decided: c.decided,
    gaps: c.gaps,
    rules: c.rules,
    today: c.today,
    maxYears: c.pay.maxYears,
    target: c.pay.targetSalary,
    stage: c.stage,
    contacts: c.contacts,
  });
}

/** The Mentor's notes on today's Top 10, by job id: none before its morning run, or when it had nothing to add. */
export async function loadTopTenNotes(ctx: Pick<Context, "store" | "today">): Promise<Record<string, string>> {
  const run = await ctx.store.agentRunState.get(notesRunId(ctx.today)).catch(() => null);
  return notesFromAnswer(run?.state.answer);
}
