import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { demoPdf } from "@/lib/data/demoResumeFiles";
import { TEST_COMPANY, TEST_FORM } from "@/lib/domain/sampleForm";
import { buildPacket, type FormQuestion } from "@/lib/domain/formPacket";
import { fileForRole, resumeFileName } from "@/lib/domain/resumeProof";
import { isResumeSyncDay, weeklyResumeNotice, emptyReport } from "@/lib/domain/resumeSync";
import type { Eligibility } from "@/lib/domain/types";
import { pdfText } from "@/lib/integrations/pdfText";
import { ALLOWED_HOSTS } from "@/lib/security/safeFetch";

// The answer rules the Form Answerer uses on a form for Atlas Autofill, and the resume behind them.

const ANSWERS = { fullName: "Sam Rivera", email: "sam@example.com", phone: "801-555-0100", city: "Denver, CO", links: "https://www.linkedin.com/in/sam-example https://github.com/sam-example", whyCompany: "I'm excited about {company} because of its integrations work." };
const ELIGIBLE: Eligibility = { authorized: "yes", sponsorship: "no", workedHere: "no" };
const YES_NO = [{ label: "Yes", value: "1" }, { label: "No", value: "0" }];

const QUESTIONS: FormQuestion[] = [
  { name: "first_name", label: "First Name", required: true, kind: "text" },
  { name: "last_name", label: "Last Name", required: true, kind: "text" },
  { name: "email", label: "Email", required: true, kind: "text" },
  { name: "phone", label: "Phone", required: true, kind: "text" },
  { name: "resume", label: "Resume/CV", required: true, kind: "file" },
  { name: "question_1", label: "Are you legally authorized to work in the United States?", required: true, kind: "select", options: YES_NO },
  { name: "question_2", label: "Will you now or in the future require sponsorship for employment visa status?", required: true, kind: "select", options: YES_NO },
  { name: "question_3", label: "Why do you want to work at Mock Co?", required: false, kind: "textarea" },
  { name: "gender", label: "Gender", required: false, kind: "select", options: [{ label: "Male", value: "1" }, { label: "Female", value: "2" }, { label: "I don't wish to answer", value: "3" }] },
  { name: "location", label: "Location (City)", required: true, kind: "typeahead" },
  { name: "country", label: "Country (phone number)", required: false, kind: "typeahead" },
];

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

describe("A typical form", () => {
  it("answers contact details and eligibility from what you set, and stops at nothing", () => {
    const p = buildPacket({ questions: QUESTIONS, answers: ANSWERS, eligibility: ELIGIBLE, job: { company: "Mock Co", role: "Solutions Engineer" }, resumeReady: true });
    expect(p.stops).toEqual([]);
    expect(p.items.find((i) => i.name === "first_name")).toMatchObject({ source: "bank", value: "Sam" });
    expect(p.items.find((i) => i.name === "question_1")).toMatchObject({ source: "eligibility", value: "Yes", optionValue: "1" });
    expect(p.items.find((i) => i.name === "question_2")).toMatchObject({ source: "eligibility", value: "No", optionValue: "0" });
    expect(p.items.find((i) => i.name === "gender")).toMatchObject({ source: "none", locked: true });
  });
});

describe("Which resume a form gets", () => {
  it("picks the role's own file, a row whose old name folded into the role, else the Master Resume", () => {
    const f = (n: string) => ({ name: `${n}.pdf`, url: `https://prod-files-secure.s3.us-west-2.amazonaws.com/f/${n}.pdf` });
    const sources = [
      { role: "Master Resume", file: f("master") },
      { role: "Solutions Engineer", file: f("se") },
      { role: "AI Engineer", file: f("ai") },
      { role: "AI Workflow Engineer (uses AI Engineer)", file: null },
      { role: "AI + Automation Engineer", file: f("auto") },
      { role: "Data Engineer", file: null },
    ];
    expect(fileForRole(sources, "Solutions Engineer")).toMatchObject({ resume: "Solutions Engineer", source: { file: { name: "se.pdf" } } });
    expect(fileForRole(sources, "AI Automation Engineer")).toMatchObject({ resume: "AI + Automation Engineer", source: { file: { name: "auto.pdf" } } });
    expect(fileForRole(sources.filter((s) => s.role !== "AI + Automation Engineer"), "AI Automation Engineer")).toMatchObject({ resume: "Master Resume" });
    expect(fileForRole(sources, "Data Engineer")).toMatchObject({ resume: "Master Resume", source: { file: { name: "master.pdf" } } });
    expect(fileForRole([{ role: "Data Engineer", file: null }], "Data Engineer")).toBeNull();
  });

  it("names the file for a person", () => {
    expect(resumeFileName("Sam Rivera", "Solutions Engineer")).toBe("Sam_Rivera_Solutions_Engineer_Resume.pdf");
    expect(resumeFileName("", "AI Engineer")).toBe("Resume_AI_Engineer_Resume.pdf");
  });

  it("reads a real PDF's text with the library, and leaves the file's bytes untouched", async () => {
    const bytes = demoPdf("Solutions Engineer (demo resume)", ["Sam Rivera", "Integration Analyst", "Automate record validation with custom rules."]);
    const before = sha(bytes);
    const inside = await pdfText(bytes);
    expect(inside?.pages).toBe(1);
    expect(inside?.text).toContain("Integration Analyst");
    expect(sha(bytes)).toBe(before);
    // Not a PDF, or a broken one: null, never a guess.
    expect(await pdfText(new Uint8Array(Buffer.from("%PDF-1.7 not really a pdf")))).toBeNull();
  });
});

describe("Answers that are yours to set once", () => {
  const job = { company: "Mock Co", role: "Solutions Engineer" };
  const one = (q: FormQuestion, answers: Record<string, string> = ANSWERS, eligibility: Eligibility = ELIGIBLE) => buildPacket({ questions: [q], answers, eligibility, job, resumeReady: true });
  const GENDER: FormQuestion = { name: "gender", label: "Gender", required: false, kind: "select", options: [{ label: "Male", value: "1" }, { label: "Female", value: "2" }, { label: "I don't wish to answer", value: "3" }] };

  it("answers Gender with your own fixed answer, and declines it when you set none", () => {
    expect(one(GENDER, ANSWERS, { ...ELIGIBLE, gender: "male" }).items[0]).toMatchObject({ source: "eligibility", value: "Male", optionValue: "1" });
    expect(one(GENDER, ANSWERS, { ...ELIGIBLE, gender: "female" }).items[0]).toMatchObject({ source: "eligibility", value: "Female", optionValue: "2" });
    // Not set, or set to nothing: declined, as before.
    for (const none of [ELIGIBLE, { ...ELIGIBLE, gender: "" as const }]) expect(one(GENDER, ANSWERS, none).items[0]).toMatchObject({ source: "none", value: "I don't wish to answer", locked: true });
    // Other wordings of the same answer, and a text box.
    expect(one({ ...GENDER, label: "What is your sex?", options: [{ label: "Man", value: "m" }, { label: "Woman", value: "w" }] }, ANSWERS, { ...ELIGIBLE, gender: "male" }).items[0]).toMatchObject({ value: "Man", optionValue: "m" });
    expect(one({ name: "g", label: "Gender", required: false, kind: "text" }, ANSWERS, { ...ELIGIBLE, gender: "male" }).items[0]).toMatchObject({ source: "eligibility", value: "Male" });
  });

  it("never guesses a Gender choice, and answers no other demographic question", () => {
    const male = { ...ELIGIBLE, gender: "male" as const };
    // Two choices that both say Male: declined rather than pick one.
    expect(one({ ...GENDER, options: [{ label: "Male", value: "1" }, { label: "Male (transgender)", value: "2" }, { label: "Decline to state", value: "3" }] }, ANSWERS, male).items[0]).toMatchObject({ source: "none", value: "Decline to state" });
    // No choice says it plainly, and none declines: left blank, or a stop when required.
    expect(one({ ...GENDER, options: [{ label: "Option A", value: "1" }] }, ANSWERS, male).items[0]).toMatchObject({ source: "none", value: "" });
    expect(one({ ...GENDER, required: true, options: [{ label: "Option A", value: "1" }] }, ANSWERS, male).stops).toHaveLength(1);
    // "Female" never matches a Male answer.
    expect(one({ ...GENDER, options: [{ label: "Female", value: "2" }, { label: "Prefer not to say", value: "3" }] }, ANSWERS, male).items[0]).toMatchObject({ value: "Prefer not to say" });
    for (const label of ["Are you a veteran?", "Race / Ethnicity", "Do you have a disability?", "Do you identify as transgender?", "Sexual orientation", "What are your pronouns?", "Gender pronouns"]) {
      const item = one({ name: "q", label, required: false, kind: "select", options: [{ label: "Male", value: "1" }, { label: "Yes", value: "2" }, { label: "I don't wish to answer", value: "3" }] }, ANSWERS, male).items[0]!;
      expect([label, item.source, item.value]).toEqual([label, "none", "I don't wish to answer"]);
    }
  });

  it("uses your default answer to 'how did you hear about this job', as written", () => {
    const heard = { ...ANSWERS, heardFrom: "Company careers page" };
    for (const label of ["How did you hear about this job?", "How did you hear about us?", "Where did you first learn about this role?", "How did you find out about this position?"]) {
      expect(one({ name: "q", label, required: true, kind: "text" }, heard).items[0], label).toMatchObject({ source: "bank", value: "Company careers page" });
    }
    // Asked as a list: only when your answer is exactly one of the choices.
    const list = (options: string[], required = false) => one({ name: "q", label: "How did you hear about this job?", required, kind: "select", options: options.map((o, n) => ({ label: o, value: String(n) })) }, heard);
    expect(list(["LinkedIn", "company careers page", "Referral"]).items[0]).toMatchObject({ source: "bank", value: "company careers page", optionValue: "1" });
    expect(list(["LinkedIn", "Referral"]).items[0]).toMatchObject({ source: "none", value: "" });
    expect(list(["LinkedIn", "Referral"], true).stops).toEqual(['"How did you hear about this job?" offers choices, and your saved answer is not one of them']);
    // Nothing saved: nothing is made up.
    expect(one({ name: "q", label: "How did you hear about this job?", required: false, kind: "text" }).items[0]).toMatchObject({ source: "none", value: "" });
  });

  it("shows both on the sample form of a test application", () => {
    const items = buildPacket({ questions: TEST_FORM, answers: { ...ANSWERS, heardFrom: "Company careers page" }, eligibility: { ...ELIGIBLE, gender: "male" }, job: { company: TEST_COMPANY, role: "Solutions Engineer" }, resumeReady: true }).items;
    expect(items.find((i) => i.name === "gender")).toMatchObject({ source: "eligibility", value: "Male" });
    expect(items.find((i) => i.name === "question_heard")).toMatchObject({ source: "bank", value: "Company careers page" });
    expect(items.find((i) => i.name === "question_linkedin")).toMatchObject({ source: "bank", value: "https://www.linkedin.com/in/sam-example" });
  });
});

describe("Resumes are uploaded, and the Figma update is weekly", () => {
  it("no longer fetches resumes from Notion's file storage or Figma (PR C: resumes are uploaded into Atlas)", () => {
    for (const host of ["prod-files-secure.s3.us-west-2.amazonaws.com", "api.figma.com", "figma-alpha-api.s3.us-west-2.amazonaws.com"]) expect(ALLOWED_HOSTS).not.toContain(host);
  });

  it("updates the resume text from Figma on Mondays only, and tells you every time", () => {
    expect(["2026-11-16", "2026-11-17", "2026-11-21", "2026-11-22", "2026-11-23"].map(isResumeSyncDay)).toEqual([true, false, false, false, true]);
    const none = emptyReport();
    expect(weeklyResumeNotice(none)).toEqual({ title: "Weekly resume update: no changes", body: "Your resumes in Notion already match Figma.", url: "/roles#resume-sync" });
    expect(weeklyResumeNotice({ ...none, updated: ["Solutions Engineer", "AI Engineer"] }).title).toBe("Weekly resume update: 2 resumes updated in Notion");
    expect(weeklyResumeNotice({ ...none, updated: ["AI Engineer"] }).body).toContain("put it in that row's Resume file");
    expect(weeklyResumeNotice({ ...none, conflicts: ["AI Engineer"] }).title).toBe("Weekly resume update needs a look");
    expect(weeklyResumeNotice(null, "Figma is rate-limiting requests. The next run will try again.")).toEqual({ title: "Weekly resume update did not run", body: "Figma is rate-limiting requests. The next run will try again.", url: "/roles#resume-sync" });
  });
});

