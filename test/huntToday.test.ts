import { describe, expect, it } from "vitest";
import { followUpsDue } from "@/lib/domain/careerPrep";
import { HUNT_APPLY, HUNT_DAYS, huntToday } from "@/lib/domain/huntToday";
import { prepTask } from "@/lib/domain/planTasks";
import type { TopJob } from "@/lib/domain/topTen";
import type { Application, Approval, Contact, TrackedInterview } from "@/lib/domain/types";

// "Job hunt today" (30 Nov 2026): what to apply to, prepare for, follow up on and who to ask.

const TODAY = "2026-12-01";
const job = (n: number, company = `Co${n}`) => ({ id: `j${n}`, title: `Engineer ${n}`, company, url: `https://jobs.example/${n}` }) as TopJob;
const iv = (id: string, start: string, status = "Scheduled"): TrackedInterview => ({ interviewId: id, applicationId: id, company: `Co ${id}`, role: "Software Engineer", round: "Interview 1", start, end: start, status, meetingLink: "" });
const contact = (name: string, company?: string): Contact => ({ id: `c-${name}`, name, circle: "network", email: null, phone: null, cadenceDays: 0, lastContactAt: null, birthday: null, notes: "", createdAt: "2026-11-01T00:00:00Z", ...(company ? { company } : {}) });
const app = (over: Partial<Application> = {}): Application => ({ id: "a1", company: "Quiet Co", role: "Engineer", targetRole: "", source: "Email", url: "", payText: "", tier: "semi", status: "applied", appliedOn: "2026-11-20", statusAt: "2026-11-20T15:00:00Z", notes: "", origin: "atlas", externalId: "", createdAt: "2026-11-20T15:00:00Z", ...over });
const base = { top: [] as TopJob[], interviews: [] as TrackedInterview[], applications: [] as Application[], approvals: [], contacts: [] as Contact[], tasks: [], today: TODAY, goal: 3 };

describe("huntToday", () => {
  it("apply is the first three of the Top 10, in order", () => {
    const h = huntToday({ ...base, top: [1, 2, 3, 4, 5].map((n) => job(n)) });
    expect(HUNT_APPLY).toBe(3);
    expect(h.apply.map((j) => j.id)).toEqual(["j1", "j2", "j3"]);
  });

  it("interviews run from today through seven days out, soonest first, without cancelled ones", () => {
    const h = huntToday({
      ...base,
      interviews: [iv("late", "2026-12-08T17:00:00Z"), iv("soon", "2026-12-02T17:00:00Z"), iv("far", "2026-12-09T17:00:00Z"), iv("past", "2026-11-30T17:00:00Z"), iv("gone", "2026-12-03T17:00:00Z", "Cancelled")],
    });
    expect(HUNT_DAYS).toBe(7);
    expect(h.interviews.map((i) => i.company)).toEqual(["Co soon", "Co late"]);
    expect(h.interviews[0]).toMatchObject({ role: "Software Engineer", round: "Interview 1", start: "2026-12-02T17:00:00Z" });
  });

  it("prepOnPlan is true when a task with the prep title is on the Plan in any status, or the interview was given one", () => {
    const i = iv("a", "2026-12-03T17:00:00Z");
    const { title, day } = prepTask(i, TODAY)!;
    expect(huntToday({ ...base, interviews: [i], tasks: [{ title, status: "todo", day }] }).interviews[0]?.prepOnPlan).toBe(true);
    expect(huntToday({ ...base, interviews: [i], tasks: [{ title, status: "done", day }] }).interviews[0]?.prepOnPlan).toBe(true);
    expect(huntToday({ ...base, interviews: [i], prepped: ["a"] }).interviews[0]?.prepOnPlan).toBe(true);
    expect(huntToday({ ...base, interviews: [i] }).interviews[0]?.prepOnPlan).toBe(false);
  });

  it("a prep task for another interview with the same title, on another day, does not count", () => {
    const i = iv("a", "2026-12-06T17:00:00Z");
    const { title } = prepTask(i, TODAY)!;
    expect(huntToday({ ...base, interviews: [i], tasks: [{ title, status: "done", day: "2026-11-28" }] }).interviews[0]?.prepOnPlan).toBe(false);
  });

  it("leaves out an interview that already ended today", () => {
    const over = { ...iv("over", "2026-12-01T15:00:00Z"), end: "2026-12-01T16:00:00Z" };
    const later = { ...iv("later", "2026-12-01T20:00:00Z"), end: "2026-12-01T21:00:00Z" };
    const h = huntToday({ ...base, interviews: [over, later], now: new Date("2026-12-01T17:00:00Z") });
    expect(h.interviews.map((x) => x.interviewId)).toEqual(["later"]);
  });

  it("shows no role for an interview with a blank or unlisted role", () => {
    const h = huntToday({ ...base, interviews: [{ ...iv("a", "2026-12-03T17:00:00Z"), role: "Role not listed" }, { ...iv("b", "2026-12-04T17:00:00Z"), role: "" }] });
    expect(h.interviews.map((x) => x.role)).toEqual(["", ""]);
  });

  it("follow-ups are the applications due one, as id, company and role", () => {
    const apps = [app(), app({ id: "a2", appliedOn: "2026-11-30", statusAt: "2026-11-30T15:00:00Z" })];
    const h = huntToday({ ...base, applications: apps });
    expect(h.followUps).toEqual(followUpsDue(apps, [], TODAY).map((a) => ({ id: a.id, company: a.company, role: a.role, draft: false })));
    expect(h.followUps).toEqual([{ id: "a1", company: "Quiet Co", role: "Engineer", draft: false }]);
  });

  it("an application whose follow-up draft waits in the Apply Queue shows as a draft; a decided draft does not", () => {
    const approval = (applicationId: string, status: Approval["status"]): Approval => ({ id: `f-${applicationId}`, kind: "follow-up", title: "Follow up", detail: "", url: "", matchId: null, applicationId, status, decidedAt: status === "pending" ? null : "2026-11-30T10:00:00Z", createdAt: "2026-11-29T10:00:00Z" });
    const apps = [app({ id: "a1", company: "Waiting Co" }), app({ id: "a2", company: "Sent Co" })];
    const h = huntToday({ ...base, applications: apps, approvals: [approval("a1", "pending"), approval("a2", "approved")] });
    expect(h.followUps).toEqual([{ id: "a1", company: "Waiting Co", role: "Engineer", draft: true }]);
    expect(h.empty).toBe(false);
  });

  it("referrals list a contact once per job at their company, for the first three jobs only", () => {
    const top = [job(1, "Acme"), job(2, "Acme Inc."), job(3, "Zed"), job(4, "Acme")];
    const h = huntToday({ ...base, top, contacts: [contact("Sam", "Acme"), contact("Pat", "Acme"), contact("Kim")] });
    expect(h.referrals.map((r) => [r.name, r.title])).toEqual([
      ["Sam", "Engineer 1"],
      ["Pat", "Engineer 1"],
      ["Sam", "Engineer 2"],
      ["Pat", "Engineer 2"],
    ]);
    expect(h.referrals[0]).toMatchObject({ contactId: "c-Sam", company: "Acme" });
  });

  it("two same-titled jobs at one company with one contact give two referrals with distinct job ids", () => {
    const a = { ...job(1, "Acme"), title: "Engineer" } as TopJob;
    const b = { ...job(2, "Acme"), title: "Engineer" } as TopJob;
    const h = huntToday({ ...base, top: [a, b], contacts: [contact("Sam", "Acme")] });
    expect(h.referrals.map((r) => r.jobId)).toEqual(["j1", "j2"]);
  });

  it("skips a referral whose contact has a blank name", () => {
    const h = huntToday({ ...base, top: [job(1, "Acme")], contacts: [contact("  ", "Acme"), contact("Sam", "Acme")] });
    expect(h.referrals.map((r) => r.name)).toEqual(["Sam"]);
  });

  it("counts applications made today and passes the goal through", () => {
    const h = huntToday({ ...base, goal: 5, applications: [app({ appliedOn: TODAY, statusAt: `${TODAY}T10:00:00Z` }), app({ id: "a2", appliedOn: TODAY, statusAt: `${TODAY}T11:00:00Z` }), app({ id: "a3", appliedOn: "2026-11-30" })] });
    expect(h.appliedToday).toBe(2);
    expect(h.goal).toBe(5);
  });

  it("is empty when there is nothing to show", () => {
    expect(huntToday(base).empty).toBe(true);
    expect(huntToday({ ...base, top: [job(1)] }).empty).toBe(false);
  });
});
