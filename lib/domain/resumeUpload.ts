// Your resumes, uploaded into Atlas as PDFs (owner's request, 25 Nov 2026): Atlas reads them and
// the Career Mentor and Ask Atlas consider them, so Notion is no longer needed for resumes.
// One resume per label: "Master Resume", or one of your top target roles. A new upload under
// the same label replaces the old one.
//
// Pure: the checks an upload must pass, and the text kept from it. No I/O.

/** The label for the resume that is not tied to one role. */
export const MASTER_RESUME = "Master Resume";
/** The biggest PDF accepted: under Vercel's 4.5 MB request limit, with room for the form. */
export const RESUME_MAX_BYTES = 4_000_000;
/** Fewer characters than this and the PDF is most likely a scan or an image: nothing to read. */
export const RESUME_MIN_CHARS = 300;
/** The most text kept from one resume. */
export const RESUME_MAX_CHARS = 40_000;

export interface StoredResume {
  id: string;
  /** "Master Resume" or a target role's name. */
  label: string;
  fileName: string;
  pages: number;
  /** Characters of text read from it. */
  chars: number;
  /** SHA-256 of the PDF, hex: the same file uploaded twice is the same resume. */
  sha256: string;
  uploadedAt: string;
}

export interface ResumeUpload {
  label: string;
  fileName: string;
  pages: number;
  text: string;
  sha256: string;
  /** The PDF itself, base64, so it can be read again later. */
  pdfBase64: string;
}

/** The labels a resume can have: the master resume, then your top roles in your order. */
export function resumeLabels(roles: readonly string[]): string[] {
  return [MASTER_RESUME, ...roles.filter((r) => r.toLowerCase() !== MASTER_RESUME.toLowerCase())];
}

/**
 * Which uploaded resume a role uses: its own, else one filed under an earlier name of the role,
 * else the master resume. Null when none of them is uploaded. Matching ignores case.
 */
export function resumeForRole(uploaded: readonly string[], role: string, formerNames: readonly string[] = []): string | null {
  const have = new Map(uploaded.map((l) => [l.trim().toLowerCase(), l]));
  for (const name of [role, ...formerNames, MASTER_RESUME]) {
    const hit = have.get(name.trim().toLowerCase());
    if (hit) return hit;
  }
  return null;
}

/** The resume to draft general answers from: the master resume, else the first role's in your order. */
export function generalResume(uploaded: readonly string[], roles: readonly string[]): string | null {
  return resumeForRole(uploaded, MASTER_RESUME) ?? roles.map((r) => resumeForRole(uploaded, r)).find(Boolean) ?? uploaded[0] ?? null;
}

/**
 * Resumes in your Target Roles order: each role's resume in the order you set, then any other
 * (the Master Resume, a former role's) by name. Matching ignores case.
 */
export function inRoleOrder<T extends { label: string }>(resumes: readonly T[], roles: readonly string[]): T[] {
  const rank = new Map(roles.map((r, i) => [r.trim().toLowerCase(), i]));
  const at = (r: T) => rank.get(r.label.trim().toLowerCase()) ?? roles.length;
  return [...resumes].sort((a, b) => at(a) - at(b) || a.label.localeCompare(b.label));
}

/** True when the bytes start like a PDF ("%PDF-"), whatever the file is called. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const head = [0x25, 0x50, 0x44, 0x46, 0x2d];
  return bytes.length >= head.length && head.every((b, i) => bytes[i] === b);
}

/** What is wrong with an upload before it is read, or null when it may be read. Each message says how to fix it. */
export function uploadProblem(u: { label: string; labels: readonly string[]; size: number; bytes?: Uint8Array }): string | null {
  if (!u.labels.includes(u.label)) return `Pick which resume this is: ${u.labels.join(", ")}.`;
  if (u.size === 0) return "The file is empty. Export the resume as a PDF and choose it again.";
  if (u.size > RESUME_MAX_BYTES) return `The PDF is ${(u.size / 1_000_000).toFixed(1)} MB; the most is ${RESUME_MAX_BYTES / 1_000_000} MB. Export it with smaller images.`;
  if (u.bytes && !looksLikePdf(u.bytes)) return "That file is not a PDF. Export the resume as a PDF and choose it again.";
  return null;
}

/** The text kept from a PDF: whitespace tidied, capped. Null when there is too little to be a resume Atlas can read. */
export function resumeText(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, RESUME_MAX_CHARS);
  return text.length >= RESUME_MIN_CHARS ? text : null;
}

/** A file name safe to show and store: the base name, no path, at most 120 characters. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[^\w .()-]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  return clean || "resume.pdf";
}
