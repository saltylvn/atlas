"use client";

import { useActionState, useTransition } from "react";
import { addGrowthItem, removeGrowthItem, setGrowthItem, toggleHabitDay } from "@/app/actions/growth";
import type { Balance, HabitView } from "@/lib/domain/personalGrowth";
import type { GrowthItem } from "@/lib/domain/types";
import { Icon } from "../Icon";

// Personal growth on the Growth tab (lib/domain/personalGrowth.ts): light tools beside the career focus.

const DAY = ["M", "T", "W", "T", "F", "S", "S"];
const hours = (min: number) => `${Math.round((min / 60) * 10) / 10} h`;

function AddForm({ kind, placeholder, notePlaceholder }: { kind: "habit" | "book" | "podcast"; placeholder: string; notePlaceholder?: string }) {
  const [state, action, pending] = useActionState(addGrowthItem, null);
  return (
    <form action={action} className="mt-2 flex flex-wrap items-center gap-2">
      <input type="hidden" name="kind" value={kind} />
      <label className="sr-only" htmlFor={`add-${kind}`}>
        {placeholder}
      </label>
      <input id={`add-${kind}`} name="title" required maxLength={200} placeholder={placeholder} className="field min-h-11 min-w-0 flex-1 text-base md:text-sm" />
      {notePlaceholder && (
        <>
          <label className="sr-only" htmlFor={`note-${kind}`}>
            {notePlaceholder}
          </label>
          <input id={`note-${kind}`} name="note" maxLength={200} placeholder={notePlaceholder} className="field min-h-11 w-40 text-base md:text-sm" />
        </>
      )}
      <button type="submit" className="btn btn-ghost btn-sm min-h-11" disabled={pending}>
        <Icon name="plus" size={14} /> Add
      </button>
      {state && !state.ok && <p className="w-full text-xs text-bad">{state.error}</p>}
    </form>
  );
}

export function Habits({ habits }: { habits: HabitView[] }) {
  const [pending, start] = useTransition();
  return (
    <div>
      {habits.length === 0 ? (
        <p className="text-sm text-ink-3">No focus habits this week. Pick up to three you want to be consistent with.</p>
      ) : (
        <ul className="space-y-2">
          {habits.map((h) => (
            <li key={h.id} className="rounded-lg border border-line p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-sm font-medium break-words">{h.title}</span>
                <span className="text-xs text-ink-3 tabular-nums">
                  {h.done}/7{h.streak > 1 ? ` · ${h.streak}-week streak` : ""}
                </span>
                <button type="button" aria-label={`Remove ${h.title}`} className="flex h-9 w-9 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2" disabled={pending} onClick={() => start(async () => void (await removeGrowthItem(h.id)))}>
                  <Icon name="x" size={14} />
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-7 gap-1" role="group" aria-label={`${h.title}: this week`}>
                {h.days.map((d, i) => (
                  <button
                    key={d.day}
                    type="button"
                    disabled={d.future || pending}
                    aria-pressed={d.done}
                    aria-label={`${d.day}${d.done ? ", done" : ""}`}
                    onClick={() => start(async () => void (await toggleHabitDay(h.id, d.day)))}
                    className={`flex min-h-11 items-center justify-center rounded-md border text-xs font-medium ${d.done ? "border-[var(--c-daily)] bg-[color:color-mix(in_oklab,var(--c-daily)_18%,var(--surface))] text-ink" : "border-line text-ink-3"} ${d.future ? "opacity-40" : ""}`}
                  >
                    {d.done ? "✓" : DAY[i]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {habits.length < 3 && <AddForm kind="habit" placeholder="A habit for this week, e.g. code 1 hour before work" />}
    </div>
  );
}

const STATUS_LABEL = { book: { active: "Reading", next: "Up next", done: "Done" }, podcast: { active: "Listening", next: "Up next", done: "Done" } } as const;

export function Shelf({ kind, items }: { kind: "book" | "podcast"; items: GrowthItem[] }) {
  const [pending, start] = useTransition();
  const labels = STATUS_LABEL[kind];
  return (
    <div>
      {items.length === 0 ? (
        <p className="text-sm text-ink-3">{kind === "book" ? "No books yet." : "No podcasts yet."}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-medium break-words ${i.status === "done" ? "text-ink-3 line-through" : ""}`}>
                  {i.focus && <span className="mr-1 text-[var(--c-daily)]">★</span>}
                  {i.title}
                </span>
                {i.note && <span className="block text-xs text-ink-3 break-words">{i.note}</span>}
              </span>
              <label className="sr-only" htmlFor={`st-${i.id}`}>
                Status of {i.title}
              </label>
              <select id={`st-${i.id}`} className="field min-h-11 text-base md:min-h-9 md:text-sm" value={i.status} disabled={pending} onChange={(e) => start(async () => void (await setGrowthItem(i.id, { status: e.target.value })))}>
                {(["active", "next", "done"] as const).map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </select>
              {i.status !== "done" && (
                <button type="button" className="btn btn-ghost btn-sm min-h-11 md:min-h-9" aria-pressed={i.focus} disabled={pending} onClick={() => start(async () => void (await setGrowthItem(i.id, { focus: !i.focus })))}>
                  {i.focus ? "This week ★" : "Make this week's"}
                </button>
              )}
              <button type="button" aria-label={`Remove ${i.title}`} className="flex h-9 w-9 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2" disabled={pending} onClick={() => start(async () => void (await removeGrowthItem(i.id)))}>
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddForm kind={kind} placeholder={kind === "book" ? "Book title" : "Podcast or episode"} notePlaceholder={kind === "book" ? "Author" : "Show"} />
    </div>
  );
}

export function BalanceView({ b }: { b: Balance }) {
  if (b.share === null) return <p className="text-sm text-ink-3">Nothing planned this week yet. Block your week on Plan to see the balance.</p>;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`Career and work ${Math.round(b.share * 100)}%, life ${100 - Math.round(b.share * 100)}%`}>
        <span className="h-full bg-[var(--c-career)]" style={{ width: `${b.share * 100}%` }} />
        <span className="h-full bg-[var(--c-daily)]" style={{ width: `${(1 - b.share) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-ink-2">
        Career and work {hours(b.career)} · learning, family, health and personal {hours(b.life)}, planned this week.
        {b.noLife && <span className="text-bad"> No personal time planned: block one hour for yourself on Plan.</span>}
      </p>
    </div>
  );
}
