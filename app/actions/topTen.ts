"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { careerPrefs } from "@/lib/agents/career";
import { getContext } from "@/lib/context";
import { roleFor } from "@/lib/domain/careerAgent";
import { addDays } from "@/lib/domain/dates";
import { memoTaskOpen } from "@/lib/domain/positioningMemo";
import { matchFromPosting, topJobTask } from "@/lib/domain/topTen";
import { recentTech } from "@/lib/marketData";
import { firstIssue, type ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// The Top 10's actions on Apply (lib/domain/topTen.ts). Both stay inside Atlas: nothing is sent or applied for.

const Job = z.object({ title: z.string().trim().min(1).max(200), company: z.string().trim().max(160) });

/** A Top 10 job as today's Plan task, never twice while the first is open. */
export async function topTenToPlan(input: unknown): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = Job.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { store, today } = await getContext();
  const task = topJobTask(p.data, today);
  if (memoTaskOpen(await store.tasks.list(), task.title)) return { ok: true, message: "Already on your Plan" };
  await store.tasks.create(task);
  revalidatePath("/");
  revalidatePath("/plan");
  return { ok: true, message: "Added to today's Plan" };
}

/** A Market job from the Top 10 into Good fits, where 👍 sends it to your Apply Queue. */
export async function addToGoodFits(input: unknown): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = z.object({ fingerprint: z.string().trim().min(1).max(200) }).safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const ctx = await getContext();
  const posting = (await recentTech(ctx, addDays(ctx.today, -7))).find((x) => x.fingerprint === p.data.fingerprint);
  if (!posting) return { ok: false, error: "That job is no longer on Market." };
  const role = roleFor(posting.title, careerPrefs(ctx.settings).roles);
  if (!role) return { ok: false, error: "That job is not in your target roles." };
  const row = matchFromPosting(posting, role.name, ctx.today);
  if ((await ctx.store.jobMatches.keys()).has(row.key)) return { ok: true, message: "Already in Good fits" };
  await ctx.store.jobMatches.add([row]);
  revalidatePath("/career");
  return { ok: true, message: "Added to Good fits. 👍 it to queue it." };
}
