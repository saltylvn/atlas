"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/context";
import { mondayOf } from "@/lib/domain/dates";
import { MAX_HABITS, toggleDay } from "@/lib/domain/personalGrowth";
import { GROWTH_KINDS, GROWTH_STATUSES } from "@/lib/domain/types";
import { firstIssue, formObject, id, localDay, type ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// Personal growth on the Growth tab (lib/domain/personalGrowth.ts): weekly focus habits, books and
// podcasts. Your own records only; nothing is sent anywhere.

const refresh = () => revalidatePath("/growth");

const NewItem = z.object({
  kind: z.enum(GROWTH_KINDS),
  title: z.string().trim().min(1, "Give it a name.").max(200),
  note: z.string().trim().max(200).default(""),
});

/** Adds a focus habit for this week (three at most), or a book or podcast (up next). */
export async function addGrowthItem(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = NewItem.safeParse(formObject(form));
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { store, today } = await getContext();
  const week = mondayOf(today);
  if (p.data.kind === "habit") {
    const items = await store.growthItems.list();
    if (items.filter((i) => i.kind === "habit" && i.weekOf === week).length >= MAX_HABITS) return { ok: false, error: `Three habits a week at most: finish or remove one first.` };
  }
  await store.growthItems.create({ kind: p.data.kind, title: p.data.title, note: p.data.note, status: p.data.kind === "habit" ? "active" : "next", focus: false, weekOf: p.data.kind === "habit" ? week : null, checked: [] });
  refresh();
  return { ok: true, message: p.data.kind === "habit" ? "Habit added for this week." : "Added to up next." };
}

/** Ticks or unticks a habit's day. */
export async function toggleHabitDay(itemId: string, day: string): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = z.object({ itemId: id, day: localDay }).safeParse({ itemId, day });
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { store, today } = await getContext();
  if (p.data.day > today) return { ok: false, error: "That day has not come yet." };
  const item = await store.growthItems.get(p.data.itemId);
  if (!item || item.kind !== "habit" || !item.weekOf) return { ok: false, error: "That habit is gone. Refresh the page." };
  const checked = toggleDay(item.checked, p.data.day, item.weekOf);
  if (!checked) return { ok: false, error: "That day is outside the habit's week." };
  await store.growthItems.update(item.id, { checked });
  refresh();
  return { ok: true };
}

/** A book or podcast: reading now, up next, or done; or the one of the week. */
export async function setGrowthItem(itemId: string, change: { status?: string; focus?: boolean }): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = z.object({ itemId: id, status: z.enum(GROWTH_STATUSES).optional(), focus: z.boolean().optional() }).safeParse({ itemId, ...change });
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { store } = await getContext();
  const item = await store.growthItems.get(p.data.itemId);
  if (!item || item.kind === "habit") return { ok: false, error: "That item is gone. Refresh the page." };
  // One of the week per kind: choosing one clears the other.
  if (p.data.focus) for (const other of (await store.growthItems.list()).filter((i) => i.kind === item.kind && i.focus && i.id !== item.id)) await store.growthItems.update(other.id, { focus: false });
  await store.growthItems.update(item.id, { ...(p.data.status ? { status: p.data.status } : {}), ...(p.data.focus !== undefined ? { focus: p.data.focus } : {}), ...(p.data.status === "done" ? { focus: false } : {}) });
  refresh();
  return { ok: true };
}

export async function removeGrowthItem(itemId: string): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = id.safeParse(itemId);
  if (!p.success) return { ok: false, error: "Bad id" };
  const { store } = await getContext();
  await store.growthItems.remove(p.data);
  refresh();
  return { ok: true };
}
