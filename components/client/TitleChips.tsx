"use client";

import { useState } from "react";
import { Icon } from "../Icon";

// The job titles one target role matches, as chips (owner's request, 29 Nov 2026). Drag a chip
// onto another role to move it there; on a phone or with the keyboard, use its "Move to" list.
// Each chip shows, in orange, how many jobs the data pipeline found for it, up to 12 months back. A title belongs to one role,
// and a role holds at most `max` titles.

export const TITLE_DRAG = "application/x-atlas-title";

const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9+]+/g, " ").replace(/\s+/g, " ").trim();

export function TitleChips({
  index,
  role,
  titles,
  roles,
  counts,
  max,
  disabled,
  onMove,
  onRemove,
  onAdd,
  onKeepBusiest,
}: {
  index: number;
  role: string;
  titles: string[];
  /** Every role's name, in order, for the Move to list. */
  roles: string[];
  counts: Readonly<Record<string, number>>;
  max: number;
  disabled: boolean;
  onMove: (title: string, from: number, to: number) => void;
  onRemove: (title: string) => void;
  onAdd: (title: string) => void;
  onKeepBusiest: () => void;
}) {
  const [over, setOver] = useState(false);
  const [draft, setDraft] = useState("");
  const tooMany = titles.length > max;
  const full = titles.length >= max;

  const add = () => {
    const t = norm(draft);
    if (t.length < 2) return;
    onAdd(t);
    setDraft("");
  };

  return (
    <div
      className={`mt-2 rounded-lg border border-dashed p-2 transition-colors ${over ? "border-brand bg-brand-soft" : "border-line"}`}
      onDragOver={(e) => {
        if (disabled || !e.dataTransfer.types.includes(TITLE_DRAG)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const raw = e.dataTransfer.getData(TITLE_DRAG);
        if (!raw) return;
        e.preventDefault();
        const { title, from } = JSON.parse(raw) as { title: string; from: number };
        if (from !== index) onMove(title, from, index);
      }}
      aria-label={`Job titles ${role} matches`}
    >
      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
        <span className={`font-medium ${tooMany ? "text-bad" : "text-ink-2"}`}>{`${titles.length} of ${max} job titles`}</span>
        {tooMany && (
          <button type="button" className="font-medium text-brand hover:underline" disabled={disabled} onClick={onKeepBusiest}>
            {`Keep the ${max} with the most postings`}
          </button>
        )}
      </div>
      {titles.length === 0 ? (
        <p className="px-1 py-2 text-xs text-ink-3">No titles: it matches its own name. Drag a title here or add one.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {titles.map((t) => (
            <li
              key={t}
              draggable={!disabled}
              onDragStart={(e) => {
                e.dataTransfer.setData(TITLE_DRAG, JSON.stringify({ title: t, from: index }));
                e.dataTransfer.effectAllowed = "move";
              }}
              className="chip flex cursor-grab items-center gap-1 active:cursor-grabbing"
            >
              <span aria-hidden className="text-ink-3">
                ⠿
              </span>
              <span className="break-all">{t}</span>
              <span className="jobs-found" title="Jobs the data pipeline found whose title contains it, up to 12 months back">{(counts[norm(t)] ?? 0).toLocaleString()}</span>
              {roles.length > 1 && (
                <select
                  className="ml-0.5 max-w-6 cursor-pointer appearance-none bg-transparent text-ink-3"
                  value=""
                  disabled={disabled}
                  aria-label={`Move "${t}" to another role`}
                  title="Move to another role"
                  onChange={(e) => e.target.value !== "" && onMove(t, index, Number(e.target.value))}
                >
                  <option value="">↔</option>
                  {roles.map((name, j) =>
                    j === index ? null : (
                      <option key={name} value={j}>
                        {`Move to ${name}`}
                      </option>
                    ),
                  )}
                </select>
              )}
              <button type="button" className="text-ink-3 hover:text-ink" disabled={disabled} aria-label={`Remove "${t}" from ${role}`} onClick={() => onRemove(t)}>
                <Icon name="x" size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-2">
        <input
          className="field min-w-0 flex-1 text-base sm:text-sm"
          placeholder={full ? `Full: ${max} titles` : "Add a job title"}
          value={draft}
          maxLength={60}
          disabled={disabled || full}
          aria-label={`Add a job title to ${role}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-ghost min-h-11" disabled={disabled || full || norm(draft).length < 2} onClick={add}>
          <Icon name="plus" size={14} /> Add
        </button>
      </div>
    </div>
  );
}
