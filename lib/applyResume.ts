import "server-only";
import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import type { Context } from "@/lib/context";
import { demoResumeFiles } from "@/lib/data/demoResumeFiles";
import { fileForRole, resumeFileName } from "@/lib/domain/resumeProof";
import { resumeForRole } from "@/lib/domain/resumeUpload";
import { roleDefs } from "@/lib/domain/roleDefs";
import { rateLimit } from "@/lib/security/rateLimit";

// The resume PDF for a target role, from the resumes you uploaded on Resumes (PR C, 29 Nov 2026:
// Notion and Figma are no longer read for resumes). Owner only (the caller went through
// getContext). Read-only.

const plain = (status: number, text: string) => new NextResponse(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export type RoleResume = { ok: true; resume: string; bytes?: Uint8Array } | { ok: false; why: string };

const NONE = "No resume uploaded for this role. Upload its PDF (or a Master Resume) on Career, Resumes.";

/**
 * Which resume Atlas uses for a role: the one you uploaded for it, else one filed under an
 * earlier name of the role, else your Master Resume. With `withFile` the PDF itself is read too.
 * Read-only. The demo answers with its sample resume when nothing is uploaded.
 */
export async function roleResume(ctx: Pick<Context, "settings" | "mode" | "store">, role: string, withFile: boolean): Promise<RoleResume> {
  try {
    const uploaded = (await ctx.store.resumes.list()).map((r) => r.label);
    // A renamed role still finds the resume filed under one of its earlier names (lib/domain/roleDefs.ts).
    const def = roleDefs(ctx.settings).find((d) => d.name === role);
    const label = resumeForRole(uploaded, role, def?.formerNames ?? []);
    if (label) {
      if (!withFile) return { ok: true, resume: label };
      const file = await ctx.store.resumes.pdf(label);
      if (!file) return { ok: false, why: `Your ${label} resume has no PDF saved. Upload it again on Career, Resumes.` };
      return { ok: true, resume: label, bytes: new Uint8Array(Buffer.from(file.pdfBase64, "base64")) };
    }
    if (ctx.mode === "live") return { ok: false, why: NONE };
    // Demo mode with nothing uploaded: the sample resume, so the preview can be tried.
    const demo = demoResumeFiles([role]);
    const pick = fileForRole(await demo.sources(), role);
    if (!pick) return { ok: false, why: NONE };
    return withFile ? { ok: true, resume: pick.resume, bytes: await demo.download(pick.source.file) } : { ok: true, resume: pick.resume };
  } catch {
    return { ok: false, why: "Your resumes could not be read just now. Try again in a minute." };
  }
}

/** Serves the PDF Atlas holds for a role, for the in-app preview. Owner only (the caller went through getContext). */
export async function roleResumeResponse(ctx: Context, role: string): Promise<NextResponse> {
  if (!role) return plain(400, "No role was named.");
  if (!rateLimit("resume-preview", 30, 10 * 60_000).allowed) return plain(429, "Opened a lot of resumes just now. Try again in a few minutes.");
  const found = await roleResume(ctx, role, true);
  if (!found.ok || !found.bytes) return plain(404, found.ok ? "The resume file was empty." : found.why);
  await audit(ctx.store, { actor: "owner", action: "apply.resume-previewed", target: "pdf", detail: `${found.resume}, ${found.bytes.length} bytes`, outcome: "success" });
  return new NextResponse(Buffer.from(found.bytes), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${resumeFileName(ctx.settings.careerAnswers?.fullName ?? "", found.resume)}"`,
      "content-length": String(found.bytes.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
