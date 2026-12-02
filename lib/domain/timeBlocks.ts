// Time blocking on Plan (owner's design, 29 Nov 2026): a day grid where each block is a task with
// a start time and a length. Blocks move in 30-minute steps; lengths run 30 minutes to 8 hours in
// 30-minute steps. Your calendar's events sit behind them as fixed grey blocks, so you plan around
// meetings. Nothing is written to your calendar.
//
// Pure: tasks and events in, positioned blocks out. No I/O.

import { localDate, localTime } from "./dates";
import { fromMinutes, toMinutes } from "./schedule";
import type { CalendarEvent, LocalDate, Task } from "./types";

/** The grid's day: 6 AM to 10 PM, in 30-minute slots. */
export const GRID = { from: 6 * 60, to: 22 * 60, step: 30 } as const;
/** The lengths a block can take: 30 minutes to 8 hours, every 30 minutes. */
export const LENGTHS: readonly number[] = Array.from({ length: 16 }, (_, i) => (i + 1) * 30);
/** The start times a block can take, every 30 minutes across the grid. */
export const STARTS: readonly number[] = Array.from({ length: (GRID.to - GRID.from) / GRID.step }, (_, i) => GRID.from + i * GRID.step);

/** "1 h 30" for 90, "30 min" for 30. */
export function lengthLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m}`;
}

/** "2:30 PM" for 870. */
export function clockLabel(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${String(min % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The nearest allowed length to an estimate: tasks made elsewhere may say 45 or 20 minutes. */
export function snapLength(min: number): number {
  const s = Math.round(min / GRID.step) * GRID.step;
  return Math.min(LENGTHS.at(-1)!, Math.max(LENGTHS[0]!, s));
}

/** A start, snapped to the nearest 30 minutes and kept on the grid so the whole block fits. */
export function snapStart(min: number, length: number = GRID.step): number {
  const s = Math.round(min / GRID.step) * GRID.step;
  return Math.max(GRID.from, Math.min(GRID.to - Math.min(length, GRID.to - GRID.from), s));
}

/** Where a point on the grid falls, in minutes: `y` pixels from the grid's top, `slotPx` pixels a slot. */
export function minutesAt(y: number, slotPx: number): number {
  return GRID.from + (y / slotPx) * GRID.step;
}

export interface Block {
  id: string;
  title: string;
  start: number;
  length: number;
  kind: "task" | "event";
  area?: Task["area"];
  done?: boolean;
  /** Side by side when blocks overlap: which column, and how many columns. */
  lane: number;
  lanes: number;
}

/** Overlapping blocks split the width: each group of overlaps gets as many columns as it needs. */
export function layOut<T extends { id: string; start: number; length: number }>(items: readonly T[]): (T & { lane: number; lanes: number })[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.length - a.length);
  const out: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) g.lanes = lanes;
    out.push(...group);
    group = [];
  };
  for (const it of sorted) {
    if (it.start >= groupEnd && group.length) close();
    const ends: number[] = [];
    for (const g of group) ends[g.lane] = Math.max(ends[g.lane] ?? 0, g.start + g.length);
    let lane = ends.findIndex((e) => e <= it.start);
    if (lane === -1) lane = ends.length;
    group.push({ ...it, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, it.start + it.length);
  }
  if (group.length) close();
  return out;
}

/**
 * One day's grid: your timed tasks as blocks, the day's untimed tasks and the backlog ready to be
 * blocked, and your calendar's timed events behind them. All-day events and events off the grid's
 * hours are left out of the grid.
 */
export function dayBlocks(tasks: readonly Task[], events: readonly CalendarEvent[], day: LocalDate, timeZone: string): { blocks: Block[]; toBlock: Task[] } {
  const timed = tasks.filter((t) => t.day === day && t.startTime && t.status !== "done");
  const own = timed.map((t) => ({ id: t.id, title: t.title, start: snapStart(toMinutes(t.startTime!), snapLength(t.estimateMin)), length: snapLength(t.estimateMin), kind: "task" as const, area: t.area, done: false }));
  const cal = events
    .filter((e) => !e.allDay && !e.free && localDate(new Date(e.start), timeZone) === day)
    .map((e) => {
      const start = toMinutes(localTime(new Date(e.start), timeZone));
      const end = localDate(new Date(e.end), timeZone) === day ? toMinutes(localTime(new Date(e.end), timeZone)) : 24 * 60;
      return { id: `event:${e.id}`, title: e.title, start: Math.max(GRID.from, start), length: Math.max(GRID.step / 2, Math.min(end, GRID.to) - Math.max(GRID.from, start)), kind: "event" as const };
    })
    .filter((e) => e.start < GRID.to && e.length > 0);
  const toBlock = tasks
    .filter((t) => t.status !== "done" && ((t.day === day && !t.startTime) || t.day === null))
    .sort((a, b) => Number(a.day === null) - Number(b.day === null) || a.title.localeCompare(b.title))
    .slice(0, 12);
  return { blocks: layOut([...cal, ...own]), toBlock };
}

/** The first free start on a day that fits a length, or null when the grid is full. */
export function firstFree(blocks: readonly Pick<Block, "start" | "length">[], length: number, notBefore: number = GRID.from): number | null {
  for (const s of STARTS) {
    if (s < notBefore || s + length > GRID.to) continue;
    if (blocks.every((b) => s + length <= b.start || s >= b.start + b.length)) return s;
  }
  return null;
}

export { fromMinutes };
