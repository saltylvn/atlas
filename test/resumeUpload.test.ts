import { describe, expect, it } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import {
  cleanFileName,
  looksLikePdf,
  generalResume,
  inRoleOrder,
  MASTER_RESUME,
  RESUME_MAX_BYTES,
  RESUME_MIN_CHARS,
  resumeForRole,
  resumeLabels,
  resumeText,
  uploadProblem,
} from "@/lib/domain/resumeUpload";
import { resumeTexts } from "@/lib/knowledge/indexer";
import { uploadResume } from "@/lib/resumes";

// Resumes uploaded into Atlas as PDFs (25 Nov 2026): the checks, the save, and Atlas before Notion.

const pdf = (body = "rest") => new TextEncoder().encode(`%PDF-1.7\n${body}`);
const LONG = "Integration Analyst. Built n8n and Python automations with tests and tracing. ".repeat(8);
const labels = resumeLabels(["AI Automation Engineer", "Software Engineer 1"]);

describe("The checks an upload must pass", () => {
  it("offers the master resume first, then your roles, once each", () => {
    expect(labels).toEqual([MASTER_RESUME, "AI Automation Engineer", "Software Engineer 1"]);
    expect(resumeLabels(["master resume", "X Engineer"])).toEqual([MASTER_RESUME, "X Engineer"]);
  });

  it("knows a PDF by its first bytes, not its name", () => {
    expect(looksLikePdf(pdf())).toBe(true);
    expect(looksLikePdf(new TextEncoder().encode("PK\u0003\u0004 a docx"))).toBe(false);
    expect(looksLikePdf(new Uint8Array())).toBe(false);
  });

  it("says how to fix a wrong label, an empty file, a big file or a non-PDF", () => {
    expect(uploadProblem({ label: "CEO", labels, size: 10 })).toContain("Pick which resume this is");
    expect(uploadProblem({ label: MASTER_RESUME, labels, size: 0 })).toContain("empty");
    expect(uploadProblem({ label: MASTER_RESUME, labels, size: RESUME_MAX_BYTES + 1 })).toContain("Export it with smaller images");
    expect(uploadProblem({ label: MASTER_RESUME, labels, size: 9, bytes: new TextEncoder().encode("not a pdf") })).toContain("not a PDF");
    expect(uploadProblem({ label: MASTER_RESUME, labels, size: 9, bytes: pdf() })).toBeNull();
  });

  it("keeps tidy text, and refuses a scan with almost none", () => {
    expect(resumeText("  Sam   Rivera \n\n\n\n Summary\u0000 ")).toBeNull();
    const kept = resumeText(`Sam  Rivera\n\n\n\n${LONG}`)!;
    expect(kept.startsWith("Sam Rivera\n\nIntegration Analyst.")).toBe(true);
    expect(kept.length).toBeGreaterThanOrEqual(RESUME_MIN_CHARS);
    expect(resumeText(null)).toBeNull();
  });

  it("keeps only a safe base name for the file", () => {
    expect(cleanFileName("C:\\Users\\me\\Resume <final>.pdf")).toBe("Resume final.pdf");
    expect(cleanFileName("../../")).toBe("resume.pdf");
  });
});

describe("Saving an upload", () => {
  const store = () => createMemoryStore(seedState(new Date("2026-11-25T18:00:00Z")));

  it("reads the text, saves it under its label, and replaces an older one", async () => {
    const s = store();
    const read = async () => ({ pages: 2, text: LONG });
    const first = await uploadResume(s, { label: MASTER_RESUME, labels, fileName: "old.pdf", bytes: pdf("a") }, read);
    expect(first).toMatchObject({ ok: true, resume: { label: MASTER_RESUME, fileName: "old.pdf", pages: 2 } });
    const again = await uploadResume(s, { label: MASTER_RESUME, labels, fileName: "new.pdf", bytes: pdf("b") }, read);
    expect(again.ok && again.resume.sha256).toMatch(/^[0-9a-f]{64}$/);
    const list = await s.resumes.list();
    expect(list.map((r) => r.fileName)).toEqual(["new.pdf"]);
    expect(list[0]).not.toHaveProperty("text");
    expect(list[0]).not.toHaveProperty("pdfBase64");
  });

  it("says why an unreadable or image-only PDF was not saved", async () => {
    const s = store();
    expect(await uploadResume(s, { label: MASTER_RESUME, labels, fileName: "x.pdf", bytes: pdf() }, async () => null)).toMatchObject({ ok: false, error: expect.stringContaining("could not read") });
    expect(await uploadResume(s, { label: MASTER_RESUME, labels, fileName: "x.pdf", bytes: pdf() }, async () => ({ pages: 1, text: "Sam" }))).toMatchObject({ ok: false, error: expect.stringContaining("scan or an image") });
    expect(await s.resumes.list()).toEqual([]);
  });
});

describe("Which resumes are indexed", () => {
  it("indexes the resumes uploaded into Atlas, master first", async () => {
    const s = createMemoryStore(seedState(new Date("2026-11-25T18:00:00Z")));
    await uploadResume(s, { label: "Software Engineer 1", labels, fileName: "se.pdf", bytes: pdf() }, async () => ({ pages: 1, text: LONG }));
    await uploadResume(s, { label: MASTER_RESUME, labels, fileName: "m.pdf", bytes: pdf() }, async () => ({ pages: 1, text: LONG }));
    const out = await resumeTexts(s);
    expect(out?.map((r) => r.role)).toEqual([MASTER_RESUME, "Software Engineer 1"]);
  });

  it("keeps what is indexed when none is uploaded or the store cannot be read", async () => {
    const s = createMemoryStore(seedState(new Date("2026-11-25T18:00:00Z")));
    expect(await resumeTexts(s)).toBeNull();
    const broken = { ...s, resumes: { ...s.resumes, texts: async () => Promise.reject(new Error("db")) } };
    expect(await resumeTexts(broken)).toBeNull();
  });
});

describe("Which uploaded resume a role uses", () => {
  it("its own, else one under an earlier name, else the master resume", () => {
    const up = [MASTER_RESUME, "Solutions Engineer", "GTM Engineer"];
    expect(resumeForRole(up, "solutions engineer")).toBe("Solutions Engineer");
    expect(resumeForRole(up, "Revenue Engineer", ["GTM Engineer"])).toBe("GTM Engineer");
    expect(resumeForRole(up, "Data Engineer")).toBe(MASTER_RESUME);
    expect(resumeForRole(["GTM Engineer"], "Data Engineer")).toBeNull();
  });

  it("drafts general answers from the master resume, else your first role's", () => {
    expect(generalResume(["GTM Engineer", MASTER_RESUME], ["GTM Engineer"])).toBe(MASTER_RESUME);
    expect(generalResume(["GTM Engineer", "Solutions Engineer"], ["Solutions Engineer", "GTM Engineer"])).toBe("Solutions Engineer");
    expect(generalResume([], ["Solutions Engineer"])).toBeNull();
  });
});

describe("Resumes in your Target Roles order", () => {
  it("follows the order you set, then the Master Resume and any other by name", () => {
    const up = [MASTER_RESUME, "Automation Engineer", "GTM Engineer", "Old Role", "solutions engineer"].map((label) => ({ label }));
    expect(inRoleOrder(up, ["Solutions Engineer", "GTM Engineer", "Automation Engineer"]).map((r) => r.label)).toEqual(["solutions engineer", "GTM Engineer", "Automation Engineer", MASTER_RESUME, "Old Role"]);
  });
});
