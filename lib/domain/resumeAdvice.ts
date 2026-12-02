// "What to change first" on the Resumes page (owner's request, 29 Nov 2026): the resume
// scorecards turned into a short, ranked to-do list. Each item names the resume, the change, and
// the evidence from the postings, so you can act on it in your resume editor.
//
// Rules only, from lib/domain/resumeScore.ts. Pure: no I/O.

import { lengthNote, type ResumeScorecard } from "./resumeScore";

export type AdviceKind = "upload" | "easy-adds" | "headline" | "numbers" | "openings" | "length" | "gaps";

export interface Advice {
  kind: AdviceKind;
  /** The resume it is about, or the role with no resume yet. */
  resume: string;
  /** What to do, starting with a verb. */
  action: string;
  /** Why: the numbers behind it. */
  why: string;
  /** Points the score could gain (out of 100), for ranking. */
  gain: number;
}

/** Most items shown. */
export const MAX_ADVICE = 8;

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function resumeAdvice(cards: readonly ResumeScorecard[], roles: readonly string[], uploaded: readonly string[]): Advice[] {
  const out: Advice[] = [];
  // A target role with no resume of its own: Autofill attaches the wrong one.
  for (const role of roles) {
    if (!uploaded.includes(role)) out.push({ kind: "upload", resume: role, action: `Upload a resume for ${role}`, why: "No PDF in Atlas for this role yet, so Autofill and the Career Mentor fall back to another resume.", gain: 30 });
  }
  for (const c of cards) {
    const easy = c.keywords.filter((k) => !k.onResume && k.haveElsewhere).slice(0, 3);
    // Keywords count 50 points spread over what postings ask for; each easy add is worth its share.
    if (easy.length) out.push({ kind: "easy-adds", resume: c.name, action: `Add ${easy.map((k) => k.skill).join(", ")} to your ${c.name} resume`, why: `You have ${easy.length === 1 ? "it" : "them"} elsewhere, and ${easy.map((k) => `${k.skill} is in ${pct(k.share)}`).join(", ")} of ${c.against} postings.`, gain: Math.round(easy.reduce((s, k) => s + k.share, 0) * 50) });
    if (!c.headline.ok) out.push({ kind: "headline", resume: c.name, action: `Put "${c.headline.wanted}" near the top of your ${c.name} resume`, why: "Screeners and parsers look for the role name in the headline first.", gain: 10 });
    const lines = c.bullets.lines;
    const ratio = lines ? c.bullets.quantified / lines : 1;
    if (lines >= 3 && ratio < 0.6) out.push({ kind: "numbers", resume: c.name, action: `Add a number to ${Math.ceil(lines * 0.6) - c.bullets.quantified} more bullets on your ${c.name} resume`, why: `${c.bullets.quantified} of ${lines} bullets carry a number (time saved, volume, %, $); aim for 6 in 10.`, gain: Math.round((0.6 - ratio) * 20) });
    if (c.bullets.weak.length) out.push({ kind: "openings", resume: c.name, action: `Rewrite ${c.bullets.weak.length} weak opening${c.bullets.weak.length === 1 ? "" : "s"} on your ${c.name} resume`, why: `Start with what you built or changed, not "${c.bullets.weak[0]!.split(/\s+/).slice(0, 3).join(" ")}…".`, gain: Math.min(10, c.bullets.weak.length * 3) });
    const length = lengthNote(c.words);
    if (!length.endsWith("one page")) out.push({ kind: "length", resume: c.name, action: length.includes("past") ? `Cut your ${c.name} resume to one page` : `Add a project or result to your ${c.name} resume`, why: length, gain: 5 });
    const gaps = c.keywords.filter((k) => !k.onResume && !k.haveElsewhere && k.share >= 0.15).slice(0, 2);
    if (gaps.length) out.push({ kind: "gaps", resume: c.name, action: `Build with ${gaps.map((k) => k.skill).join(" or ")} to close a gap for ${c.name}`, why: `${gaps.map((k) => `${k.skill} is in ${pct(k.share)}`).join(", ")} of ${c.against} postings and nothing of yours shows it yet.`, gain: Math.round(gaps.reduce((s, k) => s + k.share, 0) * 25) });
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, MAX_ADVICE);
}
