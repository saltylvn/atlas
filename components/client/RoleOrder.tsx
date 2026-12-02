"use client";

import { useState, useTransition } from "react";
import { saveTargetRoles } from "@/app/actions/roles";
import { Icon } from "../Icon";
import { CardHeader } from "../ui";
import { TitleChips } from "./TitleChips";
import { busiest } from "@/lib/domain/titleCounts";

export interface EditableRole {
  id?: string;
  name: string;
  titles: string[];
  basedOn?: string;
  formerNames?: string[];
}

/**
 * Your target roles on Target Roles, owned by Atlas: rename a role, change the job titles it
 * matches, move it up or down, take it off, or add one, then Save. A renamed role keeps its
 * titles and its history. Job titles are chips: drag one to another role, and each title sits
 * under one role only, `maxTitles` a role at most (29 Nov 2026).
 */
export function RoleOrder({
  title,
  hint,
  roles,
  choices,
  max,
  maxTitles,
  counts,
  totals,
  since,
}: {
  /** The card's header, drawn here so the View associated roles button sits beside it. */
  title: string;
  hint: string;
  roles: EditableRole[];
  choices: string[];
  max: number;
  maxTitles: number;
  counts: Readonly<Record<string, number>>;
  /** Jobs the data pipeline found per role (saved names), and the first day it counts from. */
  totals: Readonly<Record<string, number>>;
  since: string | null;
}) {
  const [list, setList] = useState(roles);
  const [open, setOpen] = useState<number | null>(null);
  // The job titles each role matches: edited once in a while, so hidden until you ask (29 Nov 2026).
  const [showTitles, setShowTitles] = useState(false);
  const [custom, setCustom] = useState("");
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = JSON.stringify(list) !== JSON.stringify(roles);
  const addable = choices.filter(
    (c) => !list.some((r) => r.name.toLowerCase() === c.toLowerCase()),
  );

  const edit = (next: EditableRole[]) => {
    setList(next);
    setNote(null);
  };
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j]!, next[i]!];
    edit(next);
    setOpen(open === i ? j : open === j ? i : open);
  };
  const set = (i: number, patch: Partial<EditableRole>) =>
    edit(list.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  // A title lives under one role: moving or adding it takes it off every other role.
  const moveTitle = (title: string, from: number, to: number) =>
    edit(
      list.map((r, k) =>
        k === from
          ? { ...r, titles: r.titles.filter((t) => t !== title) }
          : k === to && !r.titles.includes(title)
            ? { ...r, titles: [...r.titles, title] }
            : r,
      ),
    );
  const addTitle = (i: number, title: string) =>
    edit(
      list.map((r, k) =>
        k === i
          ? r.titles.includes(title)
            ? r
            : { ...r, titles: [...r.titles, title] }
          : { ...r, titles: r.titles.filter((t) => t !== title) },
      ),
    );
  const keepBusiest = (i: number) =>
    set(i, { titles: busiest(list[i]!.titles, counts, maxTitles) });
  const overFull = list
    .filter((r) => r.titles.length > maxTitles)
    .map((r) => r.name);

  return (
    <div className="space-y-3">
      <CardHeader
        title={title}
        icon="jobs"
        hint={hint}
        action={
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-11 shrink-0"
            aria-expanded={showTitles}
            onClick={() => setShowTitles(!showTitles)}
          >
            {showTitles ? "Hide associated roles" : "View associated roles"}
          </button>
        }
      />
      <ol
        className="divide-y divide-line rounded-lg border border-line"
        aria-label="Your target roles, first is most important"
      >
        {list.map((role, i) => (
          <li key={role.id ?? `new-${i}`} className="px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="w-5 font-mono text-xs text-ink-3" aria-hidden>
                {i + 1}
              </span>
              <input
                className="field min-w-0 flex-1"
                value={role.name}
                maxLength={60}
                aria-label={`Name of role ${i + 1}`}
                disabled={pending}
                onChange={(e) => set(i, { name: e.target.value })}
              />
              {role.id && roles.find((x) => x.id === role.id) && (
                <span
                  className="jobs-found shrink-0"
                  title={`Jobs the data pipeline found for this role${since ? ` since ${since}` : ""}`}
                >
                  {`${(totals[roles.find((x) => x.id === role.id)!.name] ?? 0).toLocaleString()} jobs`}
                </span>
              )}
              <button
                type="button"
                className="btn btn-ghost min-h-11 px-2"
                aria-label={`Move ${role.name} up`}
                disabled={i === 0 || pending}
                onClick={() => move(i, -1)}
              >
                <span className="inline-flex rotate-180">
                  <Icon name="chevron" size={16} />
                </span>
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-11 px-2"
                aria-label={`Move ${role.name} down`}
                disabled={i === list.length - 1 || pending}
                onClick={() => move(i, 1)}
              >
                <Icon name="chevron" size={16} />
              </button>
              <button
                type="button"
                className="btn btn-ghost min-h-11 px-2"
                aria-label={`Take ${role.name} off your list`}
                disabled={list.length === 1 || pending}
                onClick={() => {
                  edit(list.filter((_, k) => k !== i));
                  setOpen(null);
                }}
              >
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="ml-7 mt-1">
              {showTitles && (
                <TitleChips
                  index={i}
                  role={role.name}
                  titles={role.titles}
                  roles={list.map((r) => r.name)}
                  counts={counts}
                  max={maxTitles}
                  disabled={pending}
                  onMove={moveTitle}
                  onRemove={(t) =>
                    set(i, { titles: role.titles.filter((x) => x !== t) })
                  }
                  onAdd={(t) => addTitle(i, t)}
                  onKeepBusiest={() => keepBusiest(i)}
                />
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {list.length < max && (
          <>
            {addable.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-ink-2">
                <span>Add</span>
                <select
                  className="field w-auto"
                  value=""
                  disabled={pending}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    edit([
                      ...list,
                      {
                        name: e.target.value,
                        titles: [],
                        basedOn: e.target.value,
                      },
                    ]);
                  }}
                >
                  <option value="">a built-in role…</option>
                  {addable.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span className="flex items-center gap-2">
              <input
                className="field w-48"
                placeholder="or your own role"
                value={custom}
                maxLength={60}
                aria-label="A role of your own"
                disabled={pending}
                onChange={(e) => setCustom(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-ghost"
                disabled={custom.trim().length < 2 || pending}
                onClick={() => {
                  edit([...list, { name: custom.trim(), titles: [] }]);
                  setCustom("");
                  setOpen(list.length);
                }}
              >
                <Icon name="plus" size={15} /> Add
              </button>
            </span>
          </>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={!changed || pending || overFull.length > 0}
          aria-busy={pending}
          onClick={() =>
            start(async () => {
              setNote(null);
              const res = await saveTargetRoles(
                list.map(({ id, name, titles, basedOn }) => ({
                  id,
                  name,
                  titles: titles.filter(Boolean),
                  basedOn,
                })),
              );
              setNote(
                res.ok
                  ? { ok: true, text: res.message ?? "Saved." }
                  : { ok: false, text: res.error },
              );
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {changed && !pending && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setList(roles);
              setOpen(null);
              setNote(null);
            }}
          >
            Undo
          </button>
        )}
        {overFull.length > 0 && (
          <span className="text-sm text-bad break-words">{`${overFull.join(", ")}: ${maxTitles} job titles at most before you can save.`}</span>
        )}
        {note && (
          <span
            role="status"
            className={`text-sm break-words ${note.ok ? "text-ink-2" : "text-bad"}`}
          >
            {note.text}
          </span>
        )}
      </div>
      <p className="text-xs text-ink-3">
        <span className="jobs-found">Orange numbers</span> are jobs the data
        pipeline found{since ? ` since ${since}` : ""}, up to 12 months back:
        per role, each job once; per title, every job whose title contains it.
        At most {max} roles and {maxTitles} job titles each. A posting whose
        title contains one of a role&apos;s titles counts as that role; each
        title belongs to one role. Drag a title to another role, or use its ↔
        list. Renaming a role keeps its titles and its history.
      </p>
    </div>
  );
}
