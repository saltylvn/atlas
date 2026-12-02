import { NextResponse } from "next/server";
import { z } from "zod";
import { careerPrefs } from "@/lib/agents/career";
import { audit } from "@/lib/audit";
import { getContext } from "@/lib/context";
import { RESUME_MAX_BYTES, resumeLabels } from "@/lib/domain/resumeUpload";
import { pdfText } from "@/lib/integrations/pdfText";
import { uploadResume } from "@/lib/resumes";
import { rateLimit } from "@/lib/security/rateLimit";

// Upload a resume PDF (Career Desk setup). A route, not a server action: server actions take
// bodies of 200 kb at most (next.config.ts), and a resume PDF is bigger. Gated by proxy.ts and again by
// getContext (owner, two-step sign-in). Vercel caps a request body at 4.5 MB; the PDF at 4 MB.

const Fields = z.object({ label: z.string().trim().min(2).max(80) });

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export async function POST(request: Request) {
  const { store, settings } = await getContext();
  if (!rateLimit("resume-upload", 10, 10 * 60_000).allowed) return fail("Uploaded a lot just now. Wait a few minutes.", 429);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > RESUME_MAX_BYTES + 100_000) return fail(`The PDF is too big; the most is ${RESUME_MAX_BYTES / 1_000_000} MB. Export it with smaller images.`, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Send the resume as a form with a PDF file and which resume it is.");
  }
  const file = form.get("file");
  const fields = Fields.safeParse({ label: form.get("label") });
  if (!fields.success) return fail("Pick which resume this is: the master resume or one of your target roles.");
  if (!(file instanceof File)) return fail("Choose a PDF file to upload.");
  if (file.size > RESUME_MAX_BYTES) return fail(`The PDF is ${(file.size / 1_000_000).toFixed(1)} MB; the most is ${RESUME_MAX_BYTES / 1_000_000} MB. Export it with smaller images.`, 413);

  const labels = resumeLabels(careerPrefs(settings).roles.map((r) => r.name));
  const bytes = new Uint8Array(await file.arrayBuffer());
  const out = await uploadResume(store, { label: fields.data.label, labels, fileName: file.name, bytes }, pdfText);
  await audit(store, { actor: "owner", action: "resume.upload", target: fields.data.label, detail: out.ok ? `${out.resume.pages} pages, ${out.resume.chars} characters` : out.error, outcome: out.ok ? "success" : "error" });
  if (!out.ok) return fail(out.error, 422);
  return NextResponse.json({ ok: true, message: `Saved your ${out.resume.label} resume: ${out.resume.pages} page${out.resume.pages === 1 ? "" : "s"}, ${out.resume.chars.toLocaleString("en-US")} characters read.` });
}
