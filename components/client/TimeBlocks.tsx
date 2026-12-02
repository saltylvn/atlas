"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { setBlock } from "@/app/actions/plan";
import { clockLabel, firstFree, fromMinutes, GRID, layOut, LENGTHS, lengthLabel, minutesAt, snapLength, snapStart, STARTS, type Block } from "@/lib/domain/timeBlocks";
import { Icon } from "../Icon";

// Time blocking on Plan (lib/domain/timeBlocks.ts). Drag a block by its grip to move it (30-minute
// steps); drag a task from "To block" onto the grid to place it; drop a block off the grid to take
// it off. Tap a block for its start and length wheels (native pickers: a scroll wheel on iPhone).
// Pointer events, not the browser's drag and drop, so touch works on iPhone and iPad.

/** Height of one 30-minute slot, in pixels. */
const SLOT = 30;
const HEIGHT = ((GRID.to - GRID.from) / GRID.step) * SLOT;

interface ToBlock {
  id: string;
  title: string;
  estimateMin: number;
  /** In the backlog (no day yet), not on this day. */
  backlog: boolean;
}

type Drag =
  | { kind: "move"; id: string; pointerId: number; startY: number; from: number; length: number; at: number; left: boolean }
  | { kind: "place"; task: ToBlock; pointerId: number; x: number; y: number };

export function TimeBlocks({ day, dayLabel, initial, toBlock, nowMin }: { day: string; dayLabel: string; initial: Block[]; toBlock: ToBlock[]; nowMin: number | null }) {
  const router = useRouter();
  const [blocks, setBlocks] = useState(initial);
  const [tray, setTray] = useState(toBlock);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [, start] = useTransition();
  const grid = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // The server's copy wins whenever it changes (after a save, or a new day): reset during render.
  const [seen, setSeen] = useState({ initial, toBlock });
  if (seen.initial !== initial || seen.toBlock !== toBlock) {
    setSeen({ initial, toBlock });
    setBlocks(initial);
    setTray(toBlock);
  }
  // Open on the morning, or near now on today.
  useEffect(() => {
    const first = nowMin ?? blocks.find((b) => b.kind === "task")?.start ?? 9 * 60;
    scroller.current?.scrollTo({ top: Math.max(0, ((first - GRID.from) / GRID.step) * SLOT - 2 * SLOT) });
    // Only on a new day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const laid = useMemo(() => layOut(blocks), [blocks]);
  const save = (id: string, startMin: number | null, length: number, optimistic: () => void) => {
    optimistic();
    start(async () => {
      const r = await setBlock(id, day, startMin === null ? null : fromMinutes(startMin), length);
      setNote(r.ok ? null : { ok: false, text: r.error });
      router.refresh();
    });
  };

  const place = (t: ToBlock, startMin: number) => {
    const length = snapLength(t.estimateMin);
    const s = snapStart(startMin, length);
    save(t.id, s, length, () => {
      setBlocks((bs) => [...bs, { id: t.id, title: t.title, start: s, length, kind: "task", lane: 0, lanes: 1 }]);
      setTray((ts) => ts.filter((x) => x.id !== t.id));
    });
  };
  const unblock = (b: Block) =>
    save(b.id, null, b.length, () => {
      setBlocks((bs) => bs.filter((x) => x.id !== b.id));
      setTray((ts) => [{ id: b.id, title: b.title, estimateMin: b.length, backlog: false }, ...ts]);
      setSelected(null);
    });

  const overGrid = (x: number, y: number) => {
    const r = grid.current?.getBoundingClientRect();
    return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? r : null;
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.kind === "move") {
      const at = snapStart(drag.from + ((e.clientY - drag.startY) / SLOT) * GRID.step, drag.length);
      setDrag({ ...drag, at, left: !overGrid(e.clientX, e.clientY) && Math.abs(e.clientY - drag.startY) > SLOT });
    } else setDrag({ ...drag, x: e.clientX, y: e.clientY });
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.kind === "move") {
      const b = blocks.find((x) => x.id === drag.id);
      if (b && drag.left) unblock(b);
      else if (b && drag.at !== b.start) save(b.id, drag.at, b.length, () => setBlocks((bs) => bs.map((x) => (x.id === b.id ? { ...x, start: drag.at } : x))));
    } else {
      const r = overGrid(e.clientX, e.clientY);
      if (r) place(drag.task, minutesAt(e.clientY - r.top, SLOT));
    }
    setDrag(null);
  };

  const sel = blocks.find((b) => b.id === selected && b.kind === "task") ?? null;
  const area = (b: Block) => (b.area === "career" ? "var(--c-career)" : b.area === "work" ? "var(--c-build)" : "var(--c-daily)");

  return (
    <div className="space-y-3 select-none" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
      {/* To block: the day's untimed tasks, then the backlog. */}
      <div>
        <p className="mb-1.5 text-xs font-medium text-ink-2">To block on {dayLabel}: drag by the grip onto the grid, or tap +</p>
        {tray.length === 0 ? (
          <p className="text-xs text-ink-3">Nothing waiting. Add a task above, or pull one from the backlog.</p>
        ) : (
          <ul className="flex gap-1.5 overflow-x-auto pb-1">
            {tray.map((t) => (
              <li key={t.id} className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface py-1 pr-1 pl-1">
                <button
                  type="button"
                  aria-label={`Drag ${t.title} onto the grid`}
                  className="flex h-9 w-8 cursor-grab touch-none items-center justify-center text-ink-3"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag({ kind: "place", task: t, pointerId: e.pointerId, x: e.clientX, y: e.clientY });
                  }}
                >
                  ⠿
                </button>
                <span className="max-w-[12rem] truncate text-sm">{t.title}</span>
                <span className="text-xs text-ink-3">{lengthLabel(snapLength(t.estimateMin))}</span>
                {t.backlog && <span className="text-xs text-ink-3">· backlog</span>}
                <button
                  type="button"
                  aria-label={`Block ${t.title} at the next free time`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-brand hover:bg-surface-2"
                  onClick={() => {
                    const s = firstFree(blocks, snapLength(t.estimateMin), nowMin ?? GRID.from);
                    if (s === null) setNote({ ok: false, text: "No free time left on the grid that day." });
                    else place(t, s);
                  }}
                >
                  <Icon name="plus" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div ref={scroller} className="max-h-[65vh] overflow-y-auto rounded-xl border border-line">
        <div ref={grid} className="relative" style={{ height: HEIGHT }}>
          {STARTS.map((m) => (
            <div key={m} className={`absolute inset-x-0 flex border-t ${m % 60 === 0 ? "border-line" : "border-line/40 border-dashed"}`} style={{ top: ((m - GRID.from) / GRID.step) * SLOT }}>
              {m % 60 === 0 && <span className="w-14 shrink-0 -translate-y-2 bg-surface pr-1 text-right text-[11px] text-ink-3">{clockLabel(m).replace(":00", "")}</span>}
            </div>
          ))}
          {nowMin !== null && nowMin > GRID.from && nowMin < GRID.to && <div aria-hidden className="absolute right-0 left-14 border-t-2 border-[var(--c-red)]" style={{ top: ((nowMin - GRID.from) / GRID.step) * SLOT }} />}
          <div className="absolute inset-y-0 right-1 left-15">
            {laid.map((b) => {
              const moving = drag?.kind === "move" && drag.id === b.id;
              const top = (((moving ? drag.at : b.start) - GRID.from) / GRID.step) * SLOT;
              const width = 100 / b.lanes;
              const isTask = b.kind === "task";
              return (
                <div
                  key={b.id}
                  className={`absolute overflow-hidden rounded-md border px-1.5 py-0.5 text-xs ${isTask ? "bg-surface shadow-[inset_3px_0_0_var(--blk)]" : "border-dashed bg-surface-2 text-ink-3"} ${moving ? "z-10 opacity-80 ring-2 ring-[var(--blk)]" : ""} ${moving && drag.left ? "opacity-40" : ""} ${selected === b.id ? "ring-2 ring-[var(--blk)]" : ""}`}
                  style={{ top, height: Math.max(SLOT - 2, (b.length / GRID.step) * SLOT - 2), left: `${b.lane * width}%`, width: `calc(${width}% - 2px)`, ["--blk" as string]: isTask ? area(b) : "var(--line-strong)", borderColor: isTask ? "color-mix(in oklab, var(--blk) 45%, var(--line))" : undefined }}
                >
                  {isTask ? (
                    <div className="flex h-full items-start gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${b.title}`}
                        className="flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-ink-3"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDrag({ kind: "move", id: b.id, pointerId: e.pointerId, startY: e.clientY, from: b.start, length: b.length, at: b.start, left: false });
                        }}
                      >
                        ⠿
                      </button>
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(selected === b.id ? null : b.id)} aria-label={`${b.title}, ${clockLabel(b.start)}, ${lengthLabel(b.length)}: edit`}>
                        <span className="block truncate font-medium text-ink">{b.title}</span>
                        <span className="block text-ink-3">
                          {clockLabel(moving ? drag.at : b.start)} · {lengthLabel(b.length)}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <span className="block truncate" title={b.title}>
                      {b.title}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {drag?.kind === "place" && (
        <div aria-hidden className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand bg-surface px-3 py-1.5 text-sm shadow" style={{ left: drag.x, top: drag.y }}>
          {drag.task.title}
        </div>
      )}

      {sel && (
        <div className="rounded-xl border border-line p-3">
          <p className="truncate text-sm font-medium">{sel.title}</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="text-xs text-ink-2">
              Start
              <select
                className="field mt-1 block min-h-11 text-base md:text-sm"
                value={sel.start}
                onChange={(e) => {
                  const s = snapStart(Number(e.target.value), sel.length);
                  save(sel.id, s, sel.length, () => setBlocks((bs) => bs.map((x) => (x.id === sel.id ? { ...x, start: s } : x))));
                }}
              >
                {STARTS.filter((m) => m + sel.length <= GRID.to).map((m) => (
                  <option key={m} value={m}>
                    {clockLabel(m)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-ink-2">
              Length
              <select
                className="field mt-1 block min-h-11 text-base md:text-sm"
                value={sel.length}
                onChange={(e) => {
                  const length = Number(e.target.value);
                  const s = snapStart(sel.start, length);
                  save(sel.id, s, length, () => setBlocks((bs) => bs.map((x) => (x.id === sel.id ? { ...x, start: s, length } : x))));
                }}
              >
                {LENGTHS.map((l) => (
                  <option key={l} value={l}>
                    {lengthLabel(l)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => unblock(sel)}>
              Unblock
            </button>
            <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => setSelected(null)}>
              Done
            </button>
          </div>
        </div>
      )}
      {note && (
        <p role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </p>
      )}
      <p className="text-xs text-ink-3">Grey dashed blocks are your calendar, for planning around. Drop a block off the grid to unblock it. Nothing is written to your calendar.</p>
    </div>
  );
}
