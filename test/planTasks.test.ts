import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ensurePrepTasks } from "@/lib/agents/prepTasks";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { followUpTask, insightTask, PREP_TASKS_RUN, PREPPED_KEEP, prepTask, preppedFrom, prepTitle, withPrepped } from "@/lib/domain/planTasks";
import type { TrackedInterview } from "@/lib/domain/types";

// "Add to Plan" for the Mentor's advice and quiet applications, and a prep task before each interview (30 Nov 2026).

const iv = (id: string, start: string, status = "Scheduled"): TrackedInterview => ({ interviewId: id, applicationId: id, company: `Co ${id}`, role: "Software Engineer", round: "Interview 1", start, end: start, status, meetingLink: "" });

// The interviews below are dated Dec 2026; the check for past interviews uses this clock, not the real one.
const TEST_NOW = new Date("2026-12-01T12:00:00Z");

describe("planTasks", () => {
  it("an insight becomes today's career task", () => {
    const t = insightTask({ action: "Tailor your resume to the Cricut role.", title: "Tailor first" }, "2026-12-01");
    expect(t).toMatchObject({ title: "Tailor your resume to the Cricut role.", notes: "From the Mentor: Tailor first", area: "career", day: "2026-12-01" });
  });

  it("a follow-up is a quick task naming the company and role", () => {
    const t = followUpTask({ company: "Cricut", role: "Software Engineer" }, "2026-12-01");
    expect(t.title).toBe("Follow up with Cricut about Software Engineer");
    expect(t.notes).toBe("No reply in a week. From Apply.");
    expect(t.estimateMin).toBe(15);
  });

  it("a follow-up with its own next action says so; without one it says no reply in a week", () => {
    const t = followUpTask({ company: "Cricut", role: "Software Engineer", nextAction: "Send thank-you" }, "2026-12-01");
    expect(t.notes).toBe("Next step due: Send thank-you. From your Tracker.");
    expect(t.title).toBe("Follow up with Cricut about Software Engineer");
    expect(followUpTask({ company: "Cricut", role: "Software Engineer", nextAction: "" }, "2026-12-01").notes).toBe("No reply in a week. From Apply.");
  });

  it("a prep task lands the day before the interview, or today when that has passed, and is null for a past interview", () => {
    const start = "2026-12-04T17:00:00Z";
    const i = { company: "Cricut", role: "Software Engineer", round: "Interview 1", start };
    expect(prepTask(i, "2026-12-01")).toMatchObject({ title: "Prepare for Interview 1 at Cricut (Software Engineer)", notes: "Interview on Fri, Dec 4. From your Tracker.", day: "2026-12-03" });
    expect(prepTask(i, "2026-12-04")?.day).toBe("2026-12-04");
    expect(prepTask(i, "2026-12-05")).toBeNull();
  });

  it("an interview late in the evening is dated in the owner's time zone", () => {
    // 03:00 UTC on 5 Dec is 8 pm on 4 Dec in Denver.
    expect(prepTask({ company: "A", role: "B", round: "Final round", start: "2026-12-05T03:00:00Z" }, "2026-12-01")?.day).toBe("2026-12-03");
  });

  it("ensurePrepTasks makes each missing task once, and none for past or cancelled interviews", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const before = (await store.tasks.list()).length;
    const upcoming = [iv("a", "2026-12-04T17:00:00Z"), iv("b", "2026-12-05T17:00:00Z")];
    expect(await ensurePrepTasks(store, upcoming, "2026-12-01", undefined, TEST_NOW)).toBe(2);
    expect(await ensurePrepTasks(store, upcoming, "2026-12-01", undefined, TEST_NOW)).toBe(0);
    expect(await ensurePrepTasks(store, [iv("old", "2026-11-20T17:00:00Z"), iv("x", "2026-12-06T17:00:00Z", "Cancelled")], "2026-12-01", undefined, TEST_NOW)).toBe(0);
    expect((await store.tasks.list()).length).toBe(before + 2);
  });

  it("a prep task the owner already finished is not made again", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const i = iv("a", "2026-12-04T17:00:00Z");
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(1);
    const [made] = (await store.tasks.list()).filter((t) => t.title.startsWith("Prepare for Interview 1 at Co a"));
    await store.tasks.update(made!.id, { status: "done" });
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(0);
  });

  it("an interview that has already ended gets no prep task", async () => {
    const now = new Date("2026-12-01T18:00:00Z");
    const store = createMemoryStore(seedState(now));
    const over = { ...iv("e", "2026-12-01T16:00:00Z"), end: "2026-12-01T17:00:00Z" };
    expect(await ensurePrepTasks(store, [over], "2026-12-01", undefined, now)).toBe(0);
  });

  it("two interviews with the same title in one run make one task", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const same = [iv("a", "2026-12-04T17:00:00Z"), { ...iv("a", "2026-12-04T17:00:00Z"), interviewId: "dup" }];
    expect(await ensurePrepTasks(store, same, "2026-12-01", undefined, TEST_NOW)).toBe(1);
  });

  it("a prep title drops the role when it is blank or not listed", () => {
    expect(prepTitle({ round: "Interview", company: "Acme", role: "" })).toBe("Prepare for Interview at Acme");
    expect(prepTitle({ round: "Interview", company: "Acme", role: "  " })).toBe("Prepare for Interview at Acme");
    expect(prepTitle({ round: "Interview", company: "Acme", role: "Role not listed" })).toBe("Prepare for Interview at Acme");
    expect(prepTitle({ round: "Interview", company: "Acme", role: "Engineer" })).toBe("Prepare for Interview at Acme (Engineer)");
    expect(prepTask({ round: "Interview", company: "Acme", role: "", start: "2026-12-04T17:00:00Z" }, "2026-12-01")?.title).toBe("Prepare for Interview at Acme");
  });

  it("a deleted prep task is not made again at the next sync", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const i = iv("a", "2026-12-04T17:00:00Z");
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(1);
    const [made] = (await store.tasks.list()).filter((t) => t.title.startsWith("Prepare for Interview 1 at Co a"));
    await store.tasks.remove(made!.id);
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(0);
    expect((await store.tasks.list()).some((t) => t.title.startsWith("Prepare for Interview 1 at Co a"))).toBe(false);
  });

  it("a renamed prep task is not made again either", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const i = iv("a", "2026-12-04T17:00:00Z");
    await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW);
    const [made] = (await store.tasks.list()).filter((t) => t.title.startsWith("Prepare for Interview 1 at Co a"));
    await store.tasks.update(made!.id, { title: "Mock the Co a panel" });
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(0);
  });

  it("a second interview with the same round, company and role on another day gets its own task", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const first = iv("a", "2026-12-04T17:00:00Z");
    const second = { ...iv("a", "2026-12-08T17:00:00Z"), interviewId: "a-2" };
    expect(await ensurePrepTasks(store, [first], "2026-12-01", undefined, TEST_NOW)).toBe(1);
    expect(await ensurePrepTasks(store, [first, second], "2026-12-01", undefined, TEST_NOW)).toBe(1);
    expect((await store.tasks.list()).filter((t) => t.title === "Prepare for Interview 1 at Co a (Software Engineer)").map((t) => t.day).sort()).toEqual(["2026-12-03", "2026-12-07"]);
  });

  it("the sync makes no prep task for an interview linked to no application", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const loose = { ...iv("m", "2026-12-04T17:00:00Z"), applicationId: "", company: "Mock practice", role: "" };
    expect(await ensurePrepTasks(store, [loose], "2026-12-01", undefined, TEST_NOW)).toBe(0);
  });

  it("an existing prep task with the same title and day is recorded, not duplicated", async () => {
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const i = iv("a", "2026-12-04T17:00:00Z");
    await store.tasks.create(prepTask(i, "2026-12-01")!);
    expect(await ensurePrepTasks(store, [i], "2026-12-01", undefined, TEST_NOW)).toBe(0);
    expect(preppedFrom((await store.agentRunState.get(PREP_TASKS_RUN))?.state.answer)).toEqual(["a"]);
  });

  it("the record of prepped interviews keeps the last 200 ids, without repeats", () => {
    expect(PREPPED_KEEP).toBe(200);
    const many = Array.from({ length: 205 }, (_, n) => `cal:${n}`);
    const kept = withPrepped([], many);
    expect(kept).toHaveLength(200);
    expect(kept[0]).toBe("cal:5");
    expect(kept.at(-1)).toBe("cal:204");
    expect(withPrepped(["x", "y"], ["x", "z"])).toEqual(["y", "x", "z"]);
    expect(preppedFrom(undefined)).toEqual([]);
    expect(preppedFrom("not json")).toEqual([]);
    expect(preppedFrom(JSON.stringify({ ids: ["a"] }))).toEqual([]);
  });

  it("a bad entry in the record is dropped on its own, and an over-long id is never saved", async () => {
    expect(preppedFrom(JSON.stringify(["cal:a", "x".repeat(301), 1, "", "cal:b"]))).toEqual(["cal:a", "cal:b"]);
    const store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    const long = { ...iv("a", "2026-12-04T17:00:00Z"), interviewId: `cal:${"y".repeat(300)}` };
    await ensurePrepTasks(store, [long, iv("b", "2026-12-05T17:00:00Z")], "2026-12-01", undefined, TEST_NOW);
    expect(preppedFrom((await store.agentRunState.get(PREP_TASKS_RUN))?.state.answer)).toEqual(["b"]);
  });

  it("the actions go through getContext and check for an open task first", () => {
    const src = readFileSync("app/actions/career.ts", "utf8");
    for (const name of ["insightToPlan", "followUpToPlan"]) {
      const body = src.slice(src.indexOf(`export async function ${name}`));
      const fn = body.slice(0, body.indexOf("\n}\n"));
      expect(fn).toContain("getContext()");
      expect(fn).toContain("memoTaskOpen(");
    }
  });
});
