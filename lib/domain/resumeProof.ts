// Which resume file a role uses, and the link to preview it in Atlas. Pure.

import { canonicalRole } from "./targetRoles";

const key = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9+]+/g, " ").trim();

/**
 * The row for a role: the row named exactly for it, else a row whose old name folded into
 * it ("AI + Automation Engineer" holds the AI Automation Engineer resume), else the Master Resume.
 */
function rowFor<T extends { role: string }>(sources: readonly T[], role: string, has: (s: T) => boolean): T | undefined {
  const want = canonicalRole(role);
  return (
    sources.find((s) => key(s.role) === key(role) && has(s)) ??
    sources.find((s) => !/^master\b/i.test(s.role.trim()) && canonicalRole(s.role) === want && has(s)) ??
    sources.find((s) => /^master\b/i.test(s.role.trim()) && has(s))
  );
}

/** The file name a job board sees when you attach the resume. */
export const resumeFileName = (fullName: string, resume: string): string =>
  `${(fullName || "Resume").replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, "_") || "Resume"}_${resume.replace(/[^A-Za-z0-9 +]+/g, "").trim().replace(/\s+/g, "_")}_Resume.pdf`.replace(/\+/g, "and");

/** A Resumes row with the PDF in its Resume file column. */
export interface FileSource {
  role: string;
  file: { name: string; url: string } | null;
}

/**
 * The resume file to send for a role: the role's own row, or a row whose old name folded into
 * the role; else the Master Resume. Only rows that hold a file count. Says which row it used,
 * so the review can show it.
 */
export function fileForRole<T extends FileSource>(sources: readonly T[], role: string): { resume: string; source: T & { file: NonNullable<T["file"]> } } | null {
  const own = rowFor(sources, role, (s) => Boolean(s.file));
  return own?.file ? { resume: own.role.replace(/\s*\([^)]*\)\s*/g, " ").trim(), source: own as T & { file: NonNullable<T["file"]> } } : null;
}

/** Where a resume preview was opened from, and so where its Back button returns. A fixed list: the link never carries an address. */
export const PREVIEW_BACK = { brief: "/", fits: "/career#fits", queue: "/career#apply-lane", mac: "/career#approvals", roles: "/roles" } as const;
export type PreviewFrom = keyof typeof PREVIEW_BACK;

/** The in-app page that shows the resume you uploaded for a role. */
export const resumePreviewHref = (role: string, from: PreviewFrom): string => `/career/resume?role=${encodeURIComponent(role.slice(0, 80))}&from=${from}`;

/** A target role's name as it may appear in a link: letters, digits, spaces and a few marks, at most 80. */
export const previewRole = (raw: string | undefined): string => (raw && /^[\p{L}\p{N} .,&+/()'-]{1,80}$/u.test(raw.trim()) ? raw.trim() : "");
