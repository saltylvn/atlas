"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { getContext } from "@/lib/context";
import { pdfText } from "@/lib/integrations/pdfText";
import { indexKnowledge } from "@/lib/knowledge/indexer";
import { rereadResumes } from "@/lib/resumes";
import { coachResumes } from "@/lib/agents/resumeCoach";
import { CAREER_STAGES, STAGE_LABEL } from "@/lib/domain/resumeCoach";
import { rateLimit } from "@/lib/security/rateLimit";
import { firstIssue, id, type ActionResult } from "./_shared";
import { demoRefusal, publicDemo } from "@/lib/publicDemo";

// Your resumes in Atlas (lib/domain/resumeUpload.ts). Uploading goes through /api/resumes, since a
// PDF is bigger than a server action takes; removing one is here.

const Remove = z.object({ id });

export async function removeResume(input: {
  id: string;
}): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const { store } = await getContext();
  const parsed = Remove.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const found = (await store.resumes.list()).find(
    (r) => r.id === parsed.data.id,
  );
  if (!found)
    return {
      ok: false,
      error: "That resume is already gone. Refresh the page.",
    };
  await store.resumes.remove(found.id);
  await audit(store, {
    actor: "owner",
    action: "resume.remove",
    target: found.label,
    detail: found.fileName,
    outcome: "success",
  });
  revalidatePath("/career/setup");
  return { ok: true, message: `Removed your ${found.label} resume.` };
}

/**
 * "Read my resumes" on Resumes: reads each uploaded PDF again and refreshes what Atlas knows from
 * them (the scores and advice on the page, Ask Atlas and the Career Mentor). No AI is used.
 */
export async function readMyResumes(): Promise<ActionResult<{ read: number }>> {
  if (publicDemo()) return demoRefusal();
  const ctx = await getContext();
  if (!rateLimit("resume-reread", 4, 10 * 60_000).allowed)
    return { ok: false, error: "Read just now. Try again in a few minutes." };
  const out = await rereadResumes(ctx.store, pdfText);
  // Ask Atlas and the Mentor search the resume passages: index them now, not at the next nightly run.
  await indexKnowledge(ctx.store, ctx.settings.timezone, ctx.now, {
    embedBudget: 12,
  }).catch(() => null);
  await audit(ctx.store, {
    actor: "owner",
    action: "resume.reread",
    target: "resumes",
    detail: `${out.read.length} read, ${out.failed.length} not read`,
    outcome: out.failed.length && !out.read.length ? "error" : "success",
  });
  revalidatePath("/career/resumes");
  if (!out.read.length && !out.failed.length)
    return {
      ok: false,
      error: "No resumes uploaded yet. Upload a PDF in a role's box first.",
    };
  const read = out.read
    .map(
      (r) =>
        `${r.label} (${r.pages} page${r.pages === 1 ? "" : "s"}, ${r.words} words)`,
    )
    .join(", ");
  const failed = out.failed.map((f) => `${f.label}: ${f.why}`).join("; ");
  return {
    ok: true,
    data: { read: out.read.length },
    message: [read && `Read ${read}.`, failed && `Not read: ${failed}.`]
      .filter(Boolean)
      .join(" "),
  };
}

/** "Coach me" on Resumes: headlines, the skills to list and edits for each uploaded resume (lib/agents/resumeCoach.ts). */
export async function coachMyResumes(): Promise<ActionResult<{ coached: number }>> {
  if (publicDemo()) return demoRefusal();
  const ctx = await getContext();
  if (!rateLimit("resume-coach", 3, 10 * 60_000).allowed) return { ok: false, error: "Coached just now. Try again in a few minutes." };
  const out = await coachResumes(ctx);
  await audit(ctx.store, { actor: "owner", action: "resume.coach", target: "resumes", detail: `${out.coached.length} coached`, outcome: "success" });
  revalidatePath("/career/resumes");
  revalidatePath("/career/map");
  if (!out.coached.length) return { ok: false, error: "No resumes to coach yet. Upload a PDF in a role's box first." };
  const ai = out.coached.filter((c) => c.writer === "model").length;
  return { ok: true, data: { coached: out.coached.length }, message: `Coached ${out.coached.length} resume${out.coached.length === 1 ? "" : "s"}${ai < out.coached.length ? `; ${out.coached.length - ai} by rules only${out.why ? ` (${out.why})` : ""}` : ""}.` };
}

const Stage = z.object({ stage: z.enum(CAREER_STAGES) });

/** The career stage you target, from the toggle on Resumes and Career Map. */
export async function saveCareerStage(input: { stage: string }): Promise<ActionResult> {
  if (publicDemo()) return demoRefusal();
  const { store } = await getContext();
  const parsed = Stage.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  await store.settings.update({ careerStage: parsed.data.stage });
  revalidatePath("/career/resumes");
  revalidatePath("/career/map");
  revalidatePath("/career");
  revalidatePath("/career/market");
  return { ok: true, message: `Targeting ${STAGE_LABEL[parsed.data.stage]}. Press Coach me to coach your resumes for it.` };
}
