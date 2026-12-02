// The Resume Coach on the Resumes page (owner's design, 29 Nov 2026), in step with the Career Map.
// For each resume it gives:
//
//   headlines  2 or 3 options, written by AI from the role's postings and your resume (rules
//              fallback: role | top skills);
//   skills     the 10 to list: the role's most asked skills that you have (on the resume or
//              elsewhere), most asked first, by rules; and up to 3 gaps to build first;
//   notes      3 to 5 edits by AI, each tied to a line that is really on the resume (checked here).
//
// It reads the Career Map path for the role: the next rung's new skills and steps, so the advice
// points the same way the map does, and the map links back to the coaching for its paths.
//
// Pure: records in, checked coaching out. No I/O.

import { z } from "zod";
import { type CareerMap, type CareerPath, RUNG_LABEL } from "./careerMap";
import { specialtyOf } from "./engEvidence";
import { engTypeOf } from "./engTypes";
import type { ResumeScorecard } from "./resumeScore";
import type { TargetRole } from "./targetRoles";
import { familyOf } from "./techMarket";
import { type CareerStage } from "./levelPolicy";

// The stage names live in levelPolicy (the one level rule); re-exported so importers keep working.
export { CAREER_STAGES, STAGE_LABEL, stageOf, type CareerStage } from "./levelPolicy";
/** The Career Map rung each stage aims at: entry and early career both apply to junior roles; early career looks toward mid. */
export const STAGE_RUNG = { entry: "junior", early: "junior", mid: "mid", senior: "senior" } as const;

export const TOP_SKILLS = 10;
export const BUILD_FIRST = 3;

export interface CoachSkills {
  /** The skills to list, most asked first: you have each one. */
  top: { skill: string; share: number; onResume: boolean }[];
  /** Asked for often, and nothing of yours shows it yet: build before you claim it. */
  build: { skill: string; share: number }[];
}

export const CoachSchema = z.object({
  headlines: z.array(z.string().min(5).max(120)).min(1).max(3),
  notes: z.array(z.object({ quote: z.string().min(3).max(200), edit: z.string().min(5).max(300) })).max(5),
  writer: z.enum(["model", "rules"]),
  at: z.string().max(40),
  /** The Career Map path it was coached toward, when the role has one. */
  path: z.object({ id: z.string().max(80), name: z.string().max(80), next: z.string().max(200) }).nullable(),
});
export type Coach = z.infer<typeof CoachSchema>;

/** The skills to list on a resume, from its scorecard (what its role's postings ask for). */
export function coachSkills(card: Pick<ResumeScorecard, "keywords">): CoachSkills {
  const byShare = [...card.keywords].sort((a, b) => b.share - a.share);
  return {
    top: byShare.filter((k) => k.onResume || k.haveElsewhere).slice(0, TOP_SKILLS).map((k) => ({ skill: k.skill, share: k.share, onResume: k.onResume })),
    build: byShare.filter((k) => !k.onResume && !k.haveElsewhere).slice(0, BUILD_FIRST).map((k) => ({ skill: k.skill, share: k.share })),
  };
}

/** The rules' headline when no AI wrote one: the role, then the three most asked skills you have. */
export function rulesHeadline(role: string, skills: CoachSkills): string {
  const top = skills.top.slice(0, 3).map((s) => s.skill);
  return (top.length ? `${role} | ${top.join(", ")}` : role).slice(0, 120);
}

/** The Career Map path a target role belongs to, matched the way the map groups jobs. */
export function pathForRole(role: Pick<TargetRole, "name" | "titles">, map: CareerMap | null): CareerPath | null {
  if (!map) return null;
  for (const title of [role.name, ...role.titles]) {
    const family = familyOf(title);
    const type = family ? engTypeOf(family) : null;
    if (!type) continue;
    const spec = specialtyOf(type, title);
    const path = map.types.find((t) => t.type === type)?.paths.find((p) => p.name === spec);
    if (path) return path;
  }
  return null;
}

/**
 * What the map says about the stage you target, in one line: the rung's most asked skills and
 * the step into it (early career: the step from junior to mid).
 */
export function nextOnPath(path: CareerPath, stage: CareerStage = "early"): string {
  const level = stage === "early" ? "mid" : STAGE_RUNG[stage];
  const rung = path.rungs.find((r) => r.level === level);
  const step = path.steps.find((s) => s.to === level) ?? path.steps.find((s) => s.from === level);
  const skills = (rung?.newSkills.length ? rung.newSkills.map((s) => s.name) : (rung?.skills ?? []).slice(0, 4).map((s) => s.name)).slice(0, 4);
  const items = step?.items.map((i) => i.title) ?? [];
  const parts = [skills.length ? `${RUNG_LABEL[level]} postings ask for ${skills.join(", ")}` : "", items.length ? items.join("; ") : ""].filter(Boolean);
  return (parts.join(". ") || `${RUNG_LABEL[level]} roles on this path`).slice(0, 200);
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9%$+]+/g, " ").trim();

/**
 * The model's coaching as kept: headlines plain and distinct, notes only where the quoted line is
 * on the resume. Anything else is dropped, so no note points at text you never wrote.
 */
export function checkCoach(out: { headlines: string[]; notes: { quote: string; edit: string }[] }, resume: string): { headlines: string[]; notes: { quote: string; edit: string }[]; dropped: number } {
  const text = norm(resume);
  const headlines = [...new Set(out.headlines.map((h) => h.replace(/[<>*_`#]/g, "").replace(/\s+/g, " ").trim()).filter((h) => h.length >= 5))].slice(0, 3);
  const notes = out.notes.filter((n) => norm(n.quote).length >= 3 && text.includes(norm(n.quote))).slice(0, 5);
  return { headlines, notes, dropped: out.headlines.length - headlines.length + out.notes.length - notes.length };
}
