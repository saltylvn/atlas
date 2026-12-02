import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import type { Store } from "@/lib/data/store";
import { PREP_TASKS_RUN, preppedFrom } from "@/lib/domain/planTasks";
import type { CareerSnapshot } from "@/lib/domain/types";

// "Add to Plan" for an interview and a quiet application, run as the owner taps them (final fix wave, 30 Nov 2026).

const NOW = new Date("2026-12-01T17:00:00Z");
const h = vi.hoisted(() => ({ store: null as unknown, snapshot: null as unknown, snapshotCalls: 0 }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/context", () => ({ getContext: async () => ({ store: h.store, mode: "demo", today: "2026-12-01", now: NOW, settings: { timezone: "America/Denver" } }) }));
vi.mock("@/lib/career", () => ({
  loadCareerSnapshot: async () => {
    h.snapshotCalls++;
    return h.snapshot;
  },
}));

const interview = (interviewId: string, start: string, end = start) => ({ interviewId, applicationId: "a1", company: "Acme", role: "Engineer", round: "Interview 1", start, end, status: "Scheduled", meetingLink: "" });

describe("prepToPlan", () => {
  let store: Store;
  beforeEach(() => {
    store = createMemoryStore(seedState(NOW));
    h.store = store;
    h.snapshotCalls = 0;
    h.snapshot = { generatedAt: NOW.toISOString(), applications: [], interviews: [interview("cal:abc_123@google.com", "2026-12-04T17:00:00Z"), interview("demo:2026-12-01:16:00", "2026-12-01T13:00:00Z", "2026-12-01T14:00:00Z")] } satisfies CareerSnapshot;
  });

  it("adds prep for a calendar interview (a cal: id) and records it as prepped", async () => {
    const { prepToPlan } = await import("@/app/actions/career");
    expect(await prepToPlan("cal:abc_123@google.com")).toEqual({ ok: true, message: "Added to your Plan" });
    expect((await store.tasks.list()).filter((t) => t.title === "Prepare for Interview 1 at Acme (Engineer)")).toHaveLength(1);
    expect(preppedFrom((await store.agentRunState.get(PREP_TASKS_RUN))?.state.answer)).toEqual(["cal:abc_123@google.com"]);
    expect(await prepToPlan("cal:abc_123@google.com")).toEqual({ ok: true, message: "Already on your Plan" });
    expect((await store.tasks.list()).filter((t) => t.title === "Prepare for Interview 1 at Acme (Engineer)")).toHaveLength(1);
  });

  it("still adds the task when the prepped record cannot be saved, and a second tap does not throw", async () => {
    store.agentRunState = { ...store.agentRunState, save: async () => Promise.reject(new Error("permission denied for table agent_run_state")) };
    const { prepToPlan } = await import("@/app/actions/career");
    expect(await prepToPlan("cal:abc_123@google.com")).toEqual({ ok: true, message: "Added to your Plan" });
    expect((await store.tasks.list()).filter((t) => t.title === "Prepare for Interview 1 at Acme (Engineer)")).toHaveLength(1);
    expect(await prepToPlan("cal:abc_123@google.com")).toEqual({ ok: true, message: "Already on your Plan" });
    expect((await store.tasks.list()).filter((t) => t.title === "Prepare for Interview 1 at Acme (Engineer)")).toHaveLength(1);
  });

  it("refuses an interview that already ended, and an empty or overlong id", async () => {
    const { prepToPlan } = await import("@/app/actions/career");
    expect(await prepToPlan("demo:2026-12-01:16:00")).toEqual({ ok: false, error: "That interview has already happened." });
    expect((await prepToPlan("")).ok).toBe(false);
    expect((await prepToPlan("x".repeat(301))).ok).toBe(false);
    expect(await prepToPlan("cal:gone")).toEqual({ ok: false, error: "That interview is no longer on your calendar." });
  });
});

describe("followUpToPlan", () => {
  it("reads the next step from the application's own notes, without loading the career snapshot", async () => {
    const store = createMemoryStore(seedState(NOW));
    h.store = store;
    h.snapshotCalls = 0;
    const app = (await store.applications.list())[0]!;
    await store.applications.update(app.id, { notes: "Next: Send the thank-you note (by 2026-12-02)" });
    const { followUpToPlan } = await import("@/app/actions/career");
    expect((await followUpToPlan(app.id)).ok).toBe(true);
    const task = (await store.tasks.list()).find((t) => t.title === `Follow up with ${app.company} about ${app.role}`);
    expect(task?.notes).toBe("Next step due: Send the thank-you note. From your Tracker.");
    expect(h.snapshotCalls).toBe(0);
  });
});
