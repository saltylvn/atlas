import "server-only";
import { createHash } from "node:crypto";
import type { Store } from "@/lib/data/store";
import {
  cleanFileName,
  resumeText,
  uploadProblem,
  type StoredResume,
} from "@/lib/domain/resumeUpload";
import type { PdfTextReader } from "@/lib/integrations/pdfText";

// Uploading a resume (lib/domain/resumeUpload.ts holds the rules). The route validates the
// request and calls this; this reads the PDF's text, checks it, and saves it under its label.
// The PDF is only read: nothing in it is followed, fetched or run.

/** What reading your resumes again found: per resume, its pages and words, or why it could not be read. */
export interface RereadOutcome {
  read: { label: string; pages: number; words: number }[];
  failed: { label: string; why: string }[];
}

/**
 * Reads every uploaded resume's PDF again and saves the text Atlas works from (the Resumes
 * page's scores, Ask Atlas and the Career Mentor). The PDFs are only read.
 */
export async function rereadResumes(
  store: Store,
  read: PdfTextReader,
): Promise<RereadOutcome> {
  const out: RereadOutcome = { read: [], failed: [] };
  for (const r of await store.resumes.list()) {
    const file = await store.resumes.pdf(r.label);
    if (!file) {
      out.failed.push({
        label: r.label,
        why: "its PDF is missing: upload it again",
      });
      continue;
    }
    const pdf = await read(
      new Uint8Array(Buffer.from(file.pdfBase64, "base64")),
    );
    const text = pdf ? resumeText(pdf.text) : null;
    if (!pdf || !text) {
      out.failed.push({
        label: r.label,
        why: "Atlas could not read text from it: export it again with real text and upload it",
      });
      continue;
    }
    const pages = Math.max(1, Math.min(50, pdf.pages));
    await store.resumes.setText(r.label, { pages, text });
    out.read.push({
      label: r.label,
      pages,
      words: text.split(/\s+/).filter(Boolean).length,
    });
  }
  return out;
}

export type UploadOutcome =
  { ok: true; resume: StoredResume } | { ok: false; error: string };

export async function uploadResume(
  store: Store,
  input: {
    label: string;
    labels: readonly string[];
    fileName: string;
    bytes: Uint8Array;
  },
  read: PdfTextReader,
): Promise<UploadOutcome> {
  const problem = uploadProblem({
    label: input.label,
    labels: input.labels,
    size: input.bytes.length,
    bytes: input.bytes,
  });
  if (problem) return { ok: false, error: problem };
  const pdf = await read(input.bytes);
  if (!pdf)
    return {
      ok: false,
      error:
        "Atlas could not read that PDF. Export it again from your editor (File, Export, PDF) and upload the new file.",
    };
  const text = resumeText(pdf.text);
  if (!text)
    return {
      ok: false,
      error:
        "That PDF has almost no text Atlas can read, so it is likely a scan or an image. Export it with real text (not flattened) and upload again.",
    };
  const resume = await store.resumes.save({
    label: input.label,
    fileName: cleanFileName(input.fileName),
    pages: Math.max(1, Math.min(50, pdf.pages)),
    text,
    sha256: createHash("sha256").update(input.bytes).digest("hex"),
    pdfBase64: Buffer.from(input.bytes).toString("base64"),
  });
  return { ok: true, resume };
}
