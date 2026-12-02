import "server-only";
import { randomUUID } from "node:crypto";
import { takeAiCall } from "@/lib/ai/budget";
import { aiName, structuredWithin } from "@/lib/ai/model";
import { ResumeCoachOut, resumeCoachData, resumeCoachTask } from "@/lib/ai/prompts";
import type { Context } from "@/lib/context";
import { addDays } from "@/lib/domain/dates";
import { parseMap } from "@/lib/domain/careerMap";
import { checkCoach, coachSkills, nextOnPath, pathForRole, rulesHeadline, STAGE_LABEL, stageOf, type Coach } from "@/lib/domain/resumeCoach";
import { resumeScorecards, SCORE_DAYS } from "@/lib/domain/resumeScore";
import { recentTech } from "@/lib/marketData";
import { careerPrefs } from "./career";
import { logRun, NO_MODEL } from "./log";
import { loadMySkills } from "./mySkills";

// The Resume Coach (owner's design, 29 Nov 2026). A workflow, not an agent: for each uploaded
// resume, rules pick the skills and read the Career Map path; one model call writes headlines and
// notes; code checks every note against the resume. Display-only: it never edits a resume.

export const COACH_TASK = "Coach your resumes";
const WAIT_MS = 20_000;

export interface CoachOutcome {
  coached: { label: string; writer: "model" | "rules" }[];
  why: string;
}

export async function coachResumes(ctx: Context): Promise<CoachOutcome> {
  const runId = randomUUID();
  await logRun(ctx, { runId, agent: "mentor", task: COACH_TASK, status: "started", trigger: "owner", detail: "", ...NO_MODEL });
  const roles = careerPrefs(ctx.settings).roles;
  const stage = stageOf(ctx.settings);
  const [texts, postings, maps, mine] = await Promise.all([ctx.store.resumes.texts(), recentTech(ctx, addDays(ctx.today, -SCORE_DAYS)).catch(() => []), ctx.store.careerMaps.latest(1).catch(() => []), loadMySkills(ctx)]);
  const map = maps[0] ? parseMap(maps[0].data) : null;
  const cards = resumeScorecards(texts.map((t) => ({ name: t.label, text: t.text })), { postings, today: ctx.today, mySkills: mine.have, roleOrder: roles.map((x) => x.name) });
  const out: CoachOutcome = { coached: [], why: "" };
  for (const t of texts) {
    const card = cards.find((c) => c.name === t.label);
    if (!card) continue;
    const skills = coachSkills(card);
    const role = roles.find((x) => x.name === t.label) ?? { name: t.label, titles: [] };
    const path = pathForRole(role, map);
    const next = path ? nextOnPath(path, stage) : "";
    let coach: Coach = { headlines: [rulesHeadline(t.label, skills)], notes: [], writer: "rules", at: ctx.now.toISOString(), path: path ? { id: path.id, name: path.name, next } : null };
    const gate = await takeAiCall(ctx.store, ctx.settings, "resume-coach");
    if (gate.allowed) {
      const res = await structuredWithin(WAIT_MS, ResumeCoachOut, resumeCoachTask(), resumeCoachData({ role: t.label, stage: STAGE_LABEL[stage], skills: skills.top.map((s) => s.skill), build: skills.build.map((s) => s.skill), path: next, resume: t.text }));
      if (res.ok) {
        const checked = checkCoach(res.value, t.text);
        if (checked.headlines.length) coach = { ...coach, headlines: checked.headlines, notes: checked.notes, writer: "model" };
      } else out.why = `${aiName()} did not answer (${res.reason}); the rules' headline is shown.`;
    } else out.why = gate.why;
    await ctx.store.resumes.setCoach(t.label, coach);
    out.coached.push({ label: t.label, writer: coach.writer });
  }
  await logRun(ctx, { runId, agent: "mentor", task: COACH_TASK, status: "succeeded", trigger: "owner", detail: `${out.coached.length} resumes coached (${out.coached.filter((c) => c.writer === "model").length} by ${aiName()}), stage ${stage}`, ...NO_MODEL });
  return out;
}
