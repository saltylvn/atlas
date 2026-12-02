import { describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { balanceOf, habitsOf, shelf, toggleDay } from "@/lib/domain/personalGrowth";
import type { GrowthItem, Task } from "@/lib/domain/types";

// Personal growth on the Growth tab (29 Nov 2026): habits, reading, podcasts, balance.

const TODAY = "2026-11-26"; // a Thursday; its week starts Monday 23 Nov
const item = (o: Partial<GrowthItem>): GrowthItem => ({ id: `g${Math.random()}`, kind: "habit", title: "Code 1 hour", note: "", status: "active", focus: false, weekOf: "2026-11-23", checked: [], createdAt: "2026-11-01", ...o });
const task = (o: Partial<Task>): Task => ({ id: `t${Math.random()}`, title: "x", notes: "", status: "todo", priority: "medium", area: "career", day: "2026-11-24", startTime: null, estimateMin: 60, energy: "deep", recurrence: "none", createdAt: "", completedAt: null, ...o });

describe("Focus habits", () => {
  it("shows this week's days, ticks and a streak of strong earlier weeks", () => {
    const items = [
      item({ checked: ["2026-11-23", "2026-11-24"] }),
      item({ weekOf: "2026-11-16", checked: ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"] }),
      item({ weekOf: "2026-11-09", checked: ["2026-11-09"] }),
      item({ title: "Other", weekOf: "2026-11-16" }),
    ];
    const [h] = habitsOf(items, TODAY);
    expect(h!.days.map((d) => [d.done, d.future])).toEqual([[true, false], [true, false], [false, false], [false, false], [false, true], [false, true], [false, true]]);
    expect(h!.done).toBe(2);
    // This week (going) and last week (4 days); the week before had one tick, so the streak stops.
    expect(h!.streak).toBe(2);
  });

  it("keeps a tick inside its own week", () => {
    expect(toggleDay(["2026-11-23"], "2026-11-24", "2026-11-23")).toEqual(["2026-11-23", "2026-11-24"]);
    expect(toggleDay(["2026-11-23"], "2026-11-23", "2026-11-23")).toEqual([]);
    expect(toggleDay([], "2026-11-30", "2026-11-23")).toBeNull();
  });
});

describe("Reading, podcasts and balance", () => {
  it("lists reading now, then up next, then done, the week's pick first", () => {
    const items = [item({ kind: "book", title: "Done", status: "done", weekOf: null }), item({ kind: "book", title: "Next", status: "next", weekOf: null }), item({ kind: "book", title: "Now", status: "active", focus: true, weekOf: null }), item({ kind: "podcast", title: "Pod", weekOf: null })];
    expect(shelf(items, "book").map((i) => i.title)).toEqual(["Now", "Next", "Done"]);
    expect(shelf(items, "podcast").map((i) => i.title)).toEqual(["Pod"]);
  });

  it("splits this week's planned time into career and work against life, and flags no personal time", () => {
    const b = balanceOf([task({ estimateMin: 120 }), task({ area: "work", estimateMin: 60 }), task({ area: "learning", estimateMin: 60 }), task({ day: "2026-11-30", area: "family" }), task({ day: null, area: "health" })], TODAY);
    expect(b).toEqual({ career: 180, life: 60, share: 0.75, noLife: false });
    expect(balanceOf([task({})], TODAY).noLife).toBe(true);
    expect(balanceOf([], TODAY).share).toBeNull();
  });
});

const store = createMemoryStore(seedState(new Date("2026-11-26T18:00:00Z")));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/context", () => ({ getContext: async () => ({ store, mode: "demo", today: TODAY, settings: { timezone: "America/Denver" } }) }));
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("Personal growth actions", () => {
  it("adds up to three habits a week, ticks only days that have come, and keeps one book of the week", async () => {
    const { addGrowthItem, setGrowthItem, toggleHabitDay } = await import("@/app/actions/growth");
    for (const i of await store.growthItems.list()) await store.growthItems.remove(i.id);
    for (const t of ["A", "B", "C"]) expect((await addGrowthItem(null, form({ kind: "habit", title: t }))).ok).toBe(true);
    expect(await addGrowthItem(null, form({ kind: "habit", title: "D" }))).toMatchObject({ ok: false });
    const habit = (await store.growthItems.list()).find((i) => i.title === "A")!;
    expect(habit.weekOf).toBe("2026-11-23");
    expect((await toggleHabitDay(habit.id, "2026-11-24")).ok).toBe(true);
    expect((await toggleHabitDay(habit.id, "2026-11-28")).ok).toBe(false);
    expect((await store.growthItems.get(habit.id))!.checked).toEqual(["2026-11-24"]);

    await addGrowthItem(null, form({ kind: "book", title: "One", note: "Author" }));
    await addGrowthItem(null, form({ kind: "book", title: "Two" }));
    const books = (await store.growthItems.list()).filter((i) => i.kind === "book");
    expect(books.every((b) => b.status === "next")).toBe(true);
    await setGrowthItem(books[0]!.id, { focus: true });
    await setGrowthItem(books[1]!.id, { focus: true });
    const after = (await store.growthItems.list()).filter((i) => i.kind === "book" && i.focus);
    expect(after.map((b) => b.title)).toEqual(["Two"]);
    expect((await setGrowthItem(books[1]!.id, { status: "nope" })).ok).toBe(false);
  });
});
