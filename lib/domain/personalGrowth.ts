// Personal growth on the Growth tab (owner's design, 29 Nov 2026): a few light tools beside the
// career focus, which stays the main driver (lib/domain/northStar.ts).
//
//   habits    up to MAX_HABITS focus habits a week, a tick a day, a streak across weeks
//   reading   books: reading, next, done; one book of the week
//   podcasts  the same, for shows and episodes
//   balance   this week's blocked and planned time: career and work against everything else,
//             from your tasks (Plan's time blocks), flagged when there is no personal time
//
// Pure: records in, a view out. No I/O.

import { addDays, mondayOf } from "./dates";
import type { GrowthItem, LocalDate, Task } from "./types";

export const MAX_HABITS = 3;
export const MAX_SHELF = 12;

export interface HabitView {
  id: string;
  title: string;
  /** Monday to Sunday of its week: whether each day is ticked, and whether it is still to come. */
  days: { day: LocalDate; done: boolean; future: boolean }[];
  /** Ticks this week. */
  done: number;
  /** Weeks in a row (this one included) with a habit of the same title ticked at least 4 days. */
  streak: number;
}

export interface Balance {
  /** Minutes planned this week on career and work. */
  career: number;
  /** Minutes on everything else: learning, family, health, home, finance, personal. */
  life: number;
  /** Career share of planned time, 0 to 1, or null with nothing planned. */
  share: number | null;
  /** No personal-side time planned this week. */
  noLife: boolean;
}

export interface PersonalGrowth {
  week: LocalDate;
  habits: HabitView[];
  books: GrowthItem[];
  podcasts: GrowthItem[];
  balance: Balance;
}

const norm = (s: string) => s.trim().toLowerCase();

/** This week's habits, with their days and streaks. */
export function habitsOf(items: readonly GrowthItem[], today: LocalDate): HabitView[] {
  const week = mondayOf(today);
  const habits = items.filter((i) => i.kind === "habit");
  const strong = (h: GrowthItem) => h.checked.length >= 4;
  return habits
    .filter((h) => h.weekOf === week)
    .slice(0, MAX_HABITS)
    .map((h) => {
      // This week counts once it has a tick (it is still going); earlier weeks count when ticked 4+ days, back to the first gap.
      let streak = h.checked.length > 0 ? 1 : 0;
      for (let w = addDays(week, -7), n = 0; n < 52; w = addDays(w, -7), n++) {
        const same = habits.find((x) => x.weekOf === w && norm(x.title) === norm(h.title));
        if (!same || !strong(same)) break;
        streak++;
      }
      const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((day) => ({ day, done: h.checked.includes(day), future: day > today }));
      return { id: h.id, title: h.title, days, done: days.filter((d) => d.done).length, streak };
    });
}

/** Reading now first, then up next, then done (the most recent few). */
export function shelf(items: readonly GrowthItem[], kind: "book" | "podcast"): GrowthItem[] {
  const order = { active: 0, next: 1, done: 2 } as const;
  return items
    .filter((i) => i.kind === kind)
    .sort((a, b) => order[a.status] - order[b.status] || Number(b.focus) - Number(a.focus) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_SHELF);
}

/** This week's planned time by side, from tasks on a day this week (blocked or not), done ones included. */
export function balanceOf(tasks: readonly Task[], today: LocalDate): Balance {
  const week = mondayOf(today);
  const end = addDays(week, 6);
  const thisWeek = tasks.filter((t) => t.day !== null && t.day >= week && t.day <= end);
  const career = thisWeek.filter((t) => t.area === "career" || t.area === "work").reduce((s, t) => s + t.estimateMin, 0);
  const life = thisWeek.filter((t) => t.area !== "career" && t.area !== "work").reduce((s, t) => s + t.estimateMin, 0);
  const total = career + life;
  return { career, life, share: total ? career / total : null, noLife: total > 0 && life === 0 };
}

export function personalGrowth(items: readonly GrowthItem[], tasks: readonly Task[], today: LocalDate): PersonalGrowth {
  return { week: mondayOf(today), habits: habitsOf(items, today), books: shelf(items, "book"), podcasts: shelf(items, "podcast"), balance: balanceOf(tasks, today) };
}

/** A tick toggled on a habit's day, kept to that habit's own week. */
export function toggleDay(checked: readonly LocalDate[], day: LocalDate, weekOf: LocalDate): LocalDate[] | null {
  if (day < weekOf || day > addDays(weekOf, 6)) return null;
  return checked.includes(day) ? checked.filter((d) => d !== day) : [...checked, day].sort();
}
