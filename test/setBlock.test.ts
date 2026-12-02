import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";

// The time-block action (29 Nov 2026): validated input, only the task changes.

const store = createMemoryStore(seedState(new Date("2026-11-29T18:00:00Z")));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/context", () => ({ getContext: async () => ({ store, mode: "demo", today: "2026-11-29", settings: { timezone: "America/Denver" } }) }));

describe("setBlock", () => {
  let id = "";
  beforeEach(async () => {
    const t = await store.tasks.create({ title: "Ship the grid", notes: "", status: "todo", priority: "high", area: "career", day: null, startTime: null, estimateMin: 45, energy: "deep", recurrence: "none", completedAt: null });
    id = t.id;
  });

  it("places, moves and resizes a block in 30-minute steps, and unblocks it", async () => {
    const { setBlock } = await import("@/app/actions/plan");
    expect(await setBlock(id, "2026-11-30", "09:30", 90)).toEqual({ ok: true });
    expect(await store.tasks.get(id)).toMatchObject({ day: "2026-11-30", startTime: "09:30", estimateMin: 90 });
    expect(await setBlock(id, "2026-11-30", null, 90)).toEqual({ ok: true });
    expect(await store.tasks.get(id)).toMatchObject({ day: "2026-11-30", startTime: null });
  });

  it("refuses off-step times and lengths, and blocks that run past the grid", async () => {
    const { setBlock } = await import("@/app/actions/plan");
    expect((await setBlock(id, "2026-11-30", "09:15", 60)).ok).toBe(false);
    expect((await setBlock(id, "2026-11-30", "09:00", 45)).ok).toBe(false);
    expect((await setBlock(id, "2026-11-30", "21:30", 60)).ok).toBe(false);
    expect((await setBlock(id, "2026-11-30", "05:30", 60)).ok).toBe(false);
    expect((await setBlock("nope", "2026-11-30", "09:00", 60)).ok).toBe(false);
  });
});
