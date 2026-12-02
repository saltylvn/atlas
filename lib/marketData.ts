import "server-only";
import type { Context } from "@/lib/context";
import { addDays } from "@/lib/domain/dates";
import { TECH_KEEP_DAYS, type TechPosting } from "@/lib/domain/techMarket";
import { ttlMemo } from "./memo";

// The cleaned postings for pages that only read them (audit of 25 Nov 2026, PR 5).
//
// The Market page read every stored posting (2,385 rows, about 1 MB, on 25 Nov) from the
// database on every view, and each of its five tabs is a view. The postings change only when
// the Scout syncs, every 2 hours. So a server instance reads them once and holds them for five
// minutes: moving between tabs, the Career Map and Resume Optimization reuse that read.
//
// Safe because: the caller passes its Context, which only exists after the owner and MFA
// check; the key carries the owner's id and the day; the rows are public job postings.
// Agents use this too, through the one career loader (lib/agents/careerContext.ts): a run may work
// on a read up to five minutes old, which is fine because the postings change only at a sync.
// Not doing: a shared cache or a stored read model (one more table to keep right). If one
// instance's five minutes is not enough, that is the next step, with PR 6.

/** How long one instance keeps the postings it read. */
export const TECH_HOLD_MS = 5 * 60_000;
const held = ttlMemo<TechPosting[]>(TECH_HOLD_MS);

/** Postings last seen on or after `since`, from this instance's held read when it has one. Treat the rows as read-only. */
export async function recentTech(ctx: Pick<Context, "mode" | "userId" | "store" | "today">, since: string): Promise<TechPosting[]> {
  // Demo data already lives in memory.
  if (ctx.mode !== "live" || !ctx.userId) return ctx.store.techMarket.since(since);
  const all = await held.get(`${ctx.userId}:${ctx.today}`, async () => {
    const started = Date.now();
    // Everything kept (the table is capped), so every page shares the one read whatever window it asks for.
    const rows = await ctx.store.techMarket.since(addDays(ctx.today, -TECH_KEEP_DAYS));
    // A count and a duration only, to see in the runtime log what a fresh read costs.
    console.info(`[market] read ${rows.length} postings in ${Date.now() - started} ms`);
    return rows;
  });
  return all.filter((p) => p.lastSeen >= since);
}

/** Called when the Scout has written: this instance's next page view reads again. */
export const forgetTech = (): void => held.forget();
