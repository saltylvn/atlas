import { describe, expect, it } from "vitest";
import { observe, type MentorInput } from "@/lib/domain/mentor";
import type { Finding } from "@/lib/domain/outcomes";

// The Career Mentor reads the funnel's findings about rejections, so its advice starts from outcomes.

const base: MentorInput = {
  today: "2026-11-30",
  slot: "morning",
  roles: ["AI Engineer"],
  applications: [],
  approvals: [],
  matches: [],
  market: null,
  skills: [],
  resumes: null,
  answersWritten: 9,
  answersTotal: 9,
  linkedin: "x",
  plan: 0,
  prior: [],
};

const fast: Finding = { id: "fast-screen", text: "9 of 11 rejections came within 10 days of applying: that is a screen saying no, usually on keywords, level or a hard requirement, before a person reads closely. Tailoring and level are the levers." };
const senior: Finding = { id: "senior-silent", text: "5 applications went to senior, staff or lead titles with no reply: those ask for more years than you have. Junior, associate and level I roles are the better bet." };
const level: Finding = { id: "level-unstated", text: "Some text with no digits." };
const noneSent: Finding = { id: "none-sent", text: "No applications sent yet: the funnel starts with the first one." };
const early: Finding = { id: "early-read", text: "4 of 6 applications are old enough to judge. Read these patterns as early signs, not findings." };

const rejections = (findings?: Finding[]) => observe({ ...base, findings }).find((o) => o.id === "results:rejections");

describe("The Mentor reads your rejections", () => {
  it("turns a fast-screen finding into one results observation", () => {
    const o = rejections([fast]);
    expect(o).toBeDefined();
    expect(o!.area).toBe("results");
    expect(o!.severity).toBe(60);
    expect(o!.fact).toBe(fast.text);
    expect(o!.action).toMatch(/Tailor each application/);
    expect(o!.action).toMatch(/your level/);
    expect(o!.metric).toBe("fast-screen:9");
  });

  it("skips none-sent and early-read and uses the next finding", () => {
    expect(rejections([noneSent])).toBeUndefined();
    expect(rejections([early])).toBeUndefined();
    const o = rejections([noneSent, early, senior]);
    expect(o!.metric).toBe("senior-silent:5");
    expect(o!.action).toBe("Send the next applications to junior, associate and level I roles.");
  });

  it("raises nothing for findings that are not about rejections", () => {
    const other = (id: string): Finding => ({ id, text: `3 of 9 applications: ${id}.` });
    expect(rejections([level])).toBeUndefined();
    for (const id of ["unknown-facts", "warm", "tailored", "level-unstated"]) expect(rejections([other(id)])).toBeUndefined();
    // A rejection finding after them is still read.
    expect(rejections([other("unknown-facts"), fast])!.metric).toBe("fast-screen:9");
  });

  it("an early read lowers the severity to 45 and says it is an early sign", () => {
    const o = rejections([early, fast]);
    expect(o!.severity).toBe(45);
    expect(o!.fact).toBe(`Early sign: ${fast.text}`);
    expect(o!.metric).toBe("fast-screen:9");
  });

  it("does not repeat the applied-above-level advice as senior-silent", () => {
    const sentAbove = (n: number) => ({ id: `s${n}`, company: `Co ${n}`, role: "Senior Software Engineer", targetRole: "", source: "Email", url: "", payText: "", tier: "semi" as const, status: "applied" as const, appliedOn: "2026-11-25", statusAt: "2026-11-25T15:00:00Z", notes: "", origin: "atlas" as const, externalId: "", createdAt: "2026-11-25T15:00:00Z" });
    const withAbove = observe({ ...base, applications: [sentAbove(1), sentAbove(2)], findings: [senior] });
    expect(withAbove.some((o) => o.id === "targeting:applied-above-level")).toBe(true);
    expect(withAbove.some((o) => o.id === "results:rejections")).toBe(false);
    // fast-screen is still raised beside it.
    expect(observe({ ...base, applications: [sentAbove(1), sentAbove(2)], findings: [fast] }).some((o) => o.id === "results:rejections")).toBe(true);
  });

  it("changes nothing without findings", () => {
    const ids = (f?: Finding[]) => observe({ ...base, findings: f }).map((o) => o.id);
    expect(ids(undefined)).toEqual(ids([]));
    expect(ids(undefined)).not.toContain("results:rejections");
    expect(ids(undefined)).toEqual(observe(base).map((o) => o.id));
  });
});
