import "server-only";
import { takeAiCall } from "@/lib/ai/budget";
import { aiName, structuredWithin } from "@/lib/ai/model";
import type { Usage } from "@/lib/ai/models";
import { RoleGuessOut, roleGuessData, roleGuessTask } from "@/lib/ai/prompts";
import type { Context } from "@/lib/context";
import { acceptGuess, firstRole, roleByRules, type RolePick } from "@/lib/domain/extensionRole";
import type { FormRequest } from "@/lib/domain/extensionForm";
import { careerPrefs } from "./career";

// Atlas Autofill's Role field: which of your target roles this application is for
// (lib/domain/extensionRole.ts). Rules first; the model only when the rules cannot decide,
// and its answer counts only when it names one of your roles. Display and resume choice only.

const GUESS_WAIT_MS = 8_000;

export type RoleGuesser = (input: { roles: string[]; title: string; posting: string }) => Promise<{ role: string; company: string; usage: Usage | null; why: string }>;

export interface ExtensionRole {
  role: RolePick | null;
  /** Your top roles from Target Roles, in your order: the panel's Role list. */
  roles: string[];
  /** The company the model read from the posting, when it was asked and named one. */
  company: string;
  usage: Usage | null;
  /** Why the model's guess was not used, when it was asked. */
  why: string;
}

export async function pickExtensionRole(ctx: Context, req: Pick<FormRequest, "chosenRole" | "role" | "resume" | "title" | "posting">, guess?: RoleGuesser): Promise<ExtensionRole> {
  const list = careerPrefs(ctx.settings).roles;
  const roles = list.map((r) => r.name);
  const ruled = roleByRules({ chosen: req.chosenRole, queue: [req.resume, req.role], title: req.title }, list);
  if (ruled || list.length === 0) return { role: ruled, roles, company: "", usage: null, why: "" };
  if (!req.title.trim() && !req.posting.trim()) return { role: firstRole(list), roles, company: "", usage: null, why: "" };
  const res = await (guess ?? guessWithModel(ctx))({ roles, title: req.title, posting: req.posting });
  return { role: acceptGuess(res.role, list) ?? firstRole(list), roles, company: res.company.trim().slice(0, 120), usage: res.usage, why: res.why };
}

function guessWithModel(ctx: Context): RoleGuesser {
  return async (input) => {
    const gate = await takeAiCall(ctx.store, ctx.settings, "extension-role");
    if (!gate.allowed) return { role: "", company: "", usage: null, why: gate.why };
    const res = await structuredWithin(GUESS_WAIT_MS, RoleGuessOut, roleGuessTask(), roleGuessData(input));
    return res.ok ? { role: res.value.role, company: res.value.company, usage: res.usage ?? null, why: "" } : { role: "", company: "", usage: res.usage ?? null, why: `${aiName()} did not answer (${res.reason})` };
  };
}
