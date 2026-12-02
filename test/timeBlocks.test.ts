import { describe, expect, it } from "vitest";
import { dayBlocks, firstFree, GRID, layOut, LENGTHS, lengthLabel, minutesAt, snapLength, snapStart, STARTS } from "@/lib/domain/timeBlocks";
import type { CalendarEvent, Task } from "@/lib/domain/types";

// Time blocking on Plan (29 Nov 2026): 30-minute steps, 30 minutes to 8 hours, calendar behind.

const task = (o: Partial<Task>): Task => ({ id: `t${Math.random()}`, title: "Deep work", notes: "", status: "todo", priority: "medium", area: "career", day: "2026-11-30", startTime: null, estimateMin: 60, energy: "deep", recurrence: "none", createdAt: "", completedAt: null, ...o });
const event = (o: Partial<CalendarEvent>): CalendarEvent => ({ id: "e1", title: "Standup", start: "2026-11-30T16:00:00Z", end: "2026-11-30T16:30:00Z", allDay: false, location: "", source: "calendar", ...o });

describe("Time block steps", () => {
  it("offers 30 minutes to 8 hours in 30-minute steps, and starts every 30 minutes from 6 AM to 10 PM", () => {
    expect(LENGTHS[0]).toBe(30);
    expect(LENGTHS.at(-1)).toBe(480);
    expect(LENGTHS.every((l) => l % 30 === 0)).toBe(true);
    expect(STARTS[0]).toBe(GRID.from);
    expect(STARTS.at(-1)).toBe(GRID.to - 30);
    expect([lengthLabel(30), lengthLabel(60), lengthLabel(90)]).toEqual(["30 min", "1 h", "1 h 30"]);
  });

  it("snaps a drag to the nearest 30 minutes and keeps the whole block on the grid", () => {
    expect(snapStart(9 * 60 + 14)).toBe(9 * 60);
    expect(snapStart(9 * 60 + 16)).toBe(9 * 60 + 30);
    expect(snapStart(5 * 60)).toBe(GRID.from);
    expect(snapStart(21 * 60 + 30, 120)).toBe(20 * 60);
    expect(minutesAt(60, 30)).toBe(GRID.from + 60);
    expect([snapLength(45), snapLength(20), snapLength(900)]).toEqual([60, 30, 480]);
  });

  it("puts overlapping blocks side by side, and finds the first free time", () => {
    const laid = layOut([
      { id: "a", start: 540, length: 60 },
      { id: "b", start: 570, length: 60 },
      { id: "c", start: 660, length: 30 },
    ]);
    expect(laid.find((x) => x.id === "a")).toMatchObject({ lane: 0, lanes: 2 });
    expect(laid.find((x) => x.id === "b")).toMatchObject({ lane: 1, lanes: 2 });
    expect(laid.find((x) => x.id === "c")).toMatchObject({ lane: 0, lanes: 1 });
    expect(firstFree([{ start: GRID.from, length: 120 }], 60)).toBe(GRID.from + 120);
    expect(firstFree([{ start: GRID.from, length: GRID.to - GRID.from }], 30)).toBeNull();
  });
});

describe("A day's grid", () => {
  it("shows your timed tasks as blocks, your calendar behind them, and what is left to block", () => {
    const tasks = [
      task({ id: "timed", startTime: "10:00", estimateMin: 45 }),
      task({ id: "untimed" }),
      task({ id: "backlog", day: null }),
      task({ id: "done", startTime: "11:00", status: "done" }),
      task({ id: "other-day", day: "2026-12-01", startTime: "09:00" }),
    ];
    const events = [event({}), event({ id: "allday", allDay: true }), event({ id: "free", free: true })];
    // 16:00 UTC is 9:00 AM in Denver.
    const { blocks, toBlock } = dayBlocks(tasks, events, "2026-11-30", "America/Denver");
    expect(blocks.map((b) => [b.id, b.kind, b.start, b.length])).toEqual([
      ["event:e1", "event", 540, 30],
      ["timed", "task", 600, 60],
    ]);
    expect(toBlock.map((t) => t.id)).toEqual(["untimed", "backlog"]);
  });
});
