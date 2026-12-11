"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAnalyst } from "@/lib/agents/analyst";
import { careerPrefs } from "@/lib/agents/career";
import { runRolesReview } from "@/lib/agents/mentorRoles";
import { runRoleDescriptions } from "@/lib/agents/roleDescriptions";
import { runRoleProfiles } from "@/lib/agents/roleProfiles";
import { scanPortfolio } from "@/lib/agents/portfolio";
import { audit } from "@/lib/audit";
import { getContext } from "@/lib/context";
import { addDays } from "@/lib/domain/dates";
import { sameOrder } from "@/lib/domain/roleOutlook";
import { profilesMessage } from "@/lib/domain/roleProfile";
import { applyRoleEdits, currentName, roleDefs, type RoleDef } from "@/lib/domain/roleDefs";
import { MAX_ROLES, optionNames } from "@/lib/domain/targetRoles";
import { assertSessionIsOwner, ownerServiceStore } from "@/lib/owner";
import { rateLimit } from "@/lib/security/rateLimit";
import { id, type ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// Your target roles and their order. Atlas owns them (19 Nov 2026; names and titles too from 25 Nov):
// they live in Settings (careerRoleDefs, lib/domain/roleDefs.ts), and change only by your click, here on the Target Roles page
// or by approving the Career Mentor's proposal. Notion keeps only the resume for each role and is
// never written from here. If your order changed after a proposal was made, approving it
// writes nothing and the proposal is marked stale.

function refresh() {
  revalidatePath("/roles");
  revalidatePath("/growth");
  revalidatePath("/");
  revalidatePath("/mission");
}

const STALE = "Your role order changed after this was proposed, so nothing was written. Ask the Career Mentor again for a proposal against the new order.";

export async function decideRoleProposal(proposalId: string, decision: string): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = z.object({ proposalId: id, decision: z.enum(["approved", "dismissed"]) }).safeParse({ proposalId, decision });
  if (!p.success) return { ok: false, error: "Bad input" };
  if (!rateLimit("role-proposal", 6, 10 * 60_000).allowed) return { ok: false, error: "Tried a lot just now. Wait a few minutes." };
  const ctx = await getContext();
  const { store } = ctx;
  const proposal = await store.roleProposals.get(p.data.proposalId);
  if (!proposal || proposal.status !== "new") return { ok: false, error: "That proposal is no longer open." };
  // The pointer the Career Mentor left among its insights is closed with the proposal.
  const closePointer = async (status: "done" | "dismissed") => {
    const open = (await store.mentor.since(addDays(ctx.today, -30)).catch(() => [])).filter((i) => i.key === "roles:proposal" && i.status === "new");
    for (const i of open) await store.mentor.setStatus(i.id, status).catch(() => undefined);
  };

  if (p.data.decision === "dismissed") {
    await store.roleProposals.setStatus(proposal.id, "dismissed");
    await closePointer("dismissed");
    await audit(store, { actor: "owner", action: "roles.proposal", target: "target-roles", detail: "dismissed", outcome: "success" });
    refresh();
    return { ok: true, message: "Dismissed. The Career Mentor will not raise this same order again for three weeks." };
  }

  if (!sameOrder(careerPrefs(ctx.settings).roles.map((r) => r.name), proposal.base)) {
    await store.roleProposals.setStatus(proposal.id, "stale");
    await closePointer("dismissed");
    refresh();
    return { ok: false, error: STALE };
  }

  // Your roles keep their ids, names and titles; a built-in role the proposal adds starts from its own titles.
  const current = roleDefs(ctx.settings);
  const edits = optionNames(proposal.proposed).map((name) => {
    const own = current.find((d) => d.name === currentName(current, name));
    return own ? { id: own.id, name: own.name, titles: own.titles } : { name, titles: [], basedOn: name };
  });
  const res = applyRoleEdits(current, edits);
  if (!res.ok) return { ok: false, error: "That order has none of your roles." };
  await store.settings.update(stored(res.defs));
  await store.roleProposals.setStatus(proposal.id, "approved");
  await closePointer("done");
  await audit(store, { actor: "owner", action: "roles.proposal", target: "target-roles", detail: `approved: ${proposal.proposed.length} roles, ${proposal.added.length} added`, outcome: "success" });
  refresh();
  return { ok: true, message: "Approved. Your role order in Atlas is updated." };
}

const Edit = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,48}$/).optional(),
  name: z.string().max(80),
  titles: z.array(z.string().max(80)).max(60),
  basedOn: z.string().max(80).optional(),
});
const Edits = z.array(Edit).min(1).max(MAX_ROLES);

/** The list as saved: the role records, and their names in order for the readers that still use them. */
const stored = (defs: RoleDef[]) => ({ careerRoleDefs: defs, careerRoles: defs.map((d) => d.name) });

/**
 * Saves your target roles from Target Roles: their order, names and the job titles each matches.
 * A renamed role keeps its id and its titles, and remembers its old name.
 */
export async function saveTargetRoles(edits: unknown): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const p = Edits.safeParse(edits);
  if (!p.success) return { ok: false, error: `Keep between 1 and ${MAX_ROLES} roles.` };
  if (!rateLimit("role-order", 20, 10 * 60_000).allowed) return { ok: false, error: "Changed a lot just now. Wait a few minutes." };
  const ctx = await getContext();
  const before = roleDefs(ctx.settings);
  const res = applyRoleEdits(before, p.data);
  if (!res.ok) return { ok: false, error: res.error };
  if (JSON.stringify(res.defs) === JSON.stringify(before)) return { ok: true, message: "No change." };
  await ctx.store.settings.update(stored(res.defs));
  // An open proposal was made against the old list; it no longer applies.
  const waiting = (await ctx.store.roleProposals.recent(10).catch(() => [])).filter((x) => x.status === "new");
  for (const w of waiting) await ctx.store.roleProposals.setStatus(w.id, "stale").catch(() => undefined);
  const renamed = res.defs.filter((d) => before.some((b) => b.id === d.id && b.name !== d.name)).length;
  await audit(ctx.store, { actor: "owner", action: "roles.save", target: "target-roles", detail: `${res.defs.map((d) => d.name).join(" > ")}${renamed ? ` (${renamed} renamed)` : ""}`.slice(0, 300), outcome: "success" });
  refresh();
  revalidatePath("/career/roles");
  revalidatePath("/career");
  return { ok: true, message: "Saved. The Applications bot hunts in this order from the next run." };
}

/** Asks the Career Mentor to review your role order now, on a fresh market report. */
export async function reviewRolesNow(): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  if (!rateLimit("roles-review", 4, 10 * 60_000).allowed) return { ok: false, error: "Asked a lot just now. Try again in a few minutes." };
  const ctx = await getContext();
  const persist = ctx.mode === "live" ? (assertSessionIsOwner(ctx), ownerServiceStore()) : ctx.store;
  const latest = await ctx.store.market.latestReport().catch(() => null);
  const current = careerPrefs(ctx.settings).roles.map((r) => r.name);
  const fresh = latest?.forDate === ctx.today && latest.report.outlook && sameOrder(latest.report.outlook.filter((o) => o.target).map((o) => o.role), current);
  if (!fresh) {
    const a = await runAnalyst(ctx, { trigger: "run-now", honorPause: false, persist });
    if ("missing" in a) return { ok: false, error: `The Analyst could not write a market report: ${a.why}` };
  }
  // A fresh review replaces a proposal still waiting on you: it was made on older evidence.
  const waiting = (await ctx.store.roleProposals.recent(10).catch(() => [])).filter((p) => p.status === "new");
  for (const p of waiting) await persist.roleProposals.setStatus(p.id, "stale").catch(() => undefined);
  if (waiting.length) {
    const open = (await ctx.store.mentor.since(addDays(ctx.today, -30)).catch(() => [])).filter((i) => i.key === "roles:proposal" && i.status === "new");
    for (const i of open) await persist.mentor.setStatus(i.id, "dismissed").catch(() => undefined);
  }
  const res = await runRolesReview(ctx, { trigger: "run-now", honorPause: false, persist });
  refresh();
  return "missing" in res ? { ok: false, error: res.why } : { ok: true, message: res.headline };
}

/** Reads your GitHub projects now (the Scout does it once a day on its own). */
export async function scanGithubNow(): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  if (!rateLimit("github-scan", 3, 10 * 60_000).allowed) return { ok: false, error: "Read a lot just now. Try again in a few minutes." };
  const ctx = await getContext();
  if (ctx.mode !== "live") return { ok: false, error: "Demo mode shows sample projects. GitHub is read in the live app." };
  assertSessionIsOwner(ctx);
  const res = await scanPortfolio(ctx, { trigger: "run-now", honorPause: false, persist: ownerServiceStore(), force: true });
  await audit(ctx.store, { actor: "owner", action: "github.scan", target: "github", detail: "missing" in res ? res.missing : `${res.repos} projects`, outcome: "missing" in res && res.missing === "failed" ? "error" : "success" });
  refresh();
  return "missing" in res ? { ok: false, error: res.why } : { ok: true, message: res.report.headline };
}

/**
 * "Update now" on Target Roles: has the Career Mentor write this week's profile for each of your top
 * four roles again, from the Analyst's current numbers. If there is no recent market report
 * the Analyst runs first. It takes no input, changes no role and sends nothing; each profile
 * is one model call, inside the daily AI cap.
 */
export async function updateRoleProfiles(): Promise<ActionResult<{ written: number }>> {
  if (publicDemo()) return demoRefusal();
  if (!rateLimit("role-profiles", 2, 10 * 60_000).allowed) return { ok: false, error: "Updated just now. Try again in a few minutes." };
  const ctx = await getContext();
  let persist = ctx.store;
  if (ctx.mode === "live") {
    assertSessionIsOwner(ctx);
    persist = ownerServiceStore();
  }
  // The profiles rest on the Analyst's outlook: make sure there is a current one.
  const latest = await ctx.store.market.latestReport().catch(() => null);
  if (!latest || latest.forDate < addDays(ctx.today, -3) || !latest.report.outlook?.length) await runAnalyst(ctx, { trigger: "owner", honorPause: false, persist });
  const out = await runRoleProfiles(ctx, { trigger: "owner", honorPause: false, persist, rewrite: true });
  // Descriptions are monthly: this fills in only the roles still missing this month's, so a
  // second press spends no more search credits.
  const described = await runRoleDescriptions(ctx, { trigger: "owner", honorPause: false, persist }).catch(() => null);
  await audit(ctx.store, { actor: "owner", action: "roles.profiles-updated", target: "target roles", detail: "missing" in out ? out.why.slice(0, 120) : out.headline.slice(0, 200), outcome: "missing" in out ? "error" : "success" });
  revalidatePath("/career/roles");
  if ("missing" in out) return { ok: false, error: `The profiles were not updated: ${out.why}` };
  const about = described && !("missing" in described) && described.written.length ? ` ${described.written.length} role description${described.written.length === 1 ? "" : "s"} written.` : "";
  return { ok: true, message: `${profilesMessage(out)}${about}`, data: { written: out.written.length } };
}
