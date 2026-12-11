// Cited lines (docs/AGENT-ARCHITECTURE.md): an agent that writes for you may only say what it
// read. Each line carries the ids of the facts it rests on, and code checks that before anything
// is saved. The Planner and the Coach share these checks. Pure.

import { z } from "zod";
import { numbersIn } from "./careerMap";

export interface Fact {
  /** "a1" (a funnel line), "q2", "w1" (last week): the id a line cites. */
  id: string;
  text: string;
}

/** One line and the ids of the facts it rests on. */
export interface CitedItem {
  text: string;
  cites: string[];
}

const LINK_OR_MARKUP = /https?:\/\/|www\.|[<>*_`#[\]]/i;

/**
 * Why one line cannot stand, or "" when it can: it must cite facts that exist, state no number
 * they lack, and carry no link or markup. Each answer says what to change, not only what is wrong.
 */
export function itemProblem(item: CitedItem, facts: ReadonlyMap<string, string>): string {
  const known = item.cites.filter((c) => facts.has(c));
  if (known.length === 0) return `"${item.text.slice(0, 60)}" cites nothing that was read (${item.cites.join(", ") || "no ids"}).`;
  const bad = LINK_OR_MARKUP.exec(item.text);
  if (bad) {
    const what = bad[0].length > 1 ? "a link" : `"${bad[0]}"`;
    return `"${item.text.slice(0, 60)}" has a link or markup (${what}): write it as a plain sentence with no links, brackets or formatting, and put fact ids in "cites" only.`;
  }
  const allowed = new Set(known.flatMap((c) => numbersIn(facts.get(c)!)));
  const extra = numbersIn(item.text).filter((n) => !allowed.has(n));
  return extra.length ? `"${item.text.slice(0, 60)}" states ${extra.join(", ")}, which is not in the facts it cites.` : "";
}

/** What a separate judge returns: pass, or the checklist items that failed. */
export const JudgeOut = z.object({ pass: z.boolean(), issues: z.array(z.string().max(200)).max(4) });
