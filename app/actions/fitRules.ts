"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { getContext } from "@/lib/context";
import { FIT_AREAS, parseFitRules } from "@/lib/domain/fitRules";
import type { ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// Your fit rules (lib/domain/fitRules.ts): saved whole, and used everywhere Atlas proposes a job.

/** Saves your rules: each item one of the four levels, and only items in each area's list. */
export async function saveFitRules(input: unknown): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const rules = parseFitRules(input);
  if (!rules) return { ok: false, error: "Pick a level for each item from the lists." };
  const { store } = await getContext();
  await store.settings.update({ fitRules: rules });
  const counts = FIT_AREAS.map((a) => `${a} ${Object.keys(rules[a] ?? {}).length}`).join(", ");
  await audit(store, { actor: "owner", action: "fit-rules.save", target: "settings", detail: counts, outcome: "success" });
  for (const p of ["/career", "/", "/career/market"]) revalidatePath(p);
  return { ok: true, message: "Saved. Every list uses them now." };
}
