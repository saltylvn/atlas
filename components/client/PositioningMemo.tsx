"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { memoToPlan, writeMemoNow } from "@/app/actions/market";
import { shortDate } from "@/lib/domain/dates";
import type { Memo } from "@/lib/domain/positioningMemo";
import { Icon } from "../Icon";
import { CardHeader, Pill } from "../ui";

// The weekly positioning memo on Market (lib/domain/positioningMemo.ts): this week's memo, Write now,
// Add to Plan (its "Do this week" as a task for today), and the weeks before it.

const PARTS: { key: "aim" | "learn" | "where" | "action"; label: string }[] = [
  { key: "aim", label: "Aim" },
  { key: "learn", label: "Learn" },
  { key: "where", label: "Where" },
  { key: "action", label: "Do this week" },
];

/** Puts the memo's "Do this week" on today's Plan. */
function AddToPlan({ forDate }: { forDate: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-sm min-h-11"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const r = await memoToPlan(forDate);
            setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Added.") : r.error });
          })
        }
      >
        <Icon name="plus" size={14} /> {pending ? "Adding…" : "Add to Plan"}
      </button>
      {note && (
        <p role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}

function MemoBody({ m, plan = false }: { m: Memo; plan?: boolean }) {
  return (
    <dl className="grid gap-3">
      {PARTS.slice(0, 3).map((p) => (
        <div key={p.key}>
          <dt className="eyebrow mb-0.5">{p.label}</dt>
          <dd className="text-sm break-words">{m[p.key]}</dd>
        </div>
      ))}
      {m.watch.length > 0 && (
        <div>
          <dt className="eyebrow mb-0.5">Watch</dt>
          <dd>
            <ul className="grid gap-1.5">
              {m.watch.map((w, i) => (
                <li key={i} className="text-sm break-words">
                  {w.url ? (
                    <a href={w.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {w.text}
                    </a>
                  ) : (
                    w.text
                  )}
                  <span className="text-xs text-ink-3">
                    {" "}
                    · {w.source}
                    {w.at ? `, ${shortDate(w.at.slice(0, 10))}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      <div className="rounded-lg bg-surface-2 p-2.5">
        <dt className="eyebrow mb-0.5">Do this week</dt>
        <dd className="text-sm font-medium break-words">{m.action}</dd>
        {plan && (
          <dd>
            <AddToPlan forDate={m.forDate} />
          </dd>
        )}
      </div>
    </dl>
  );
}

export function PositioningMemo({ memos }: { memos: Memo[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, ...before] = memos;
  return (
    <section id="memo" className="card card-pad scroll-mt-20" aria-labelledby="memo-title">
      <CardHeader
        title="This week's memo"
        icon="bulb"
        hint="The market lead's positioning memo, every Monday evening, toward a strong early-career offer. Rules gather the facts; one AI call words them; code checks every number, role and source before it shows. If a check fails, the rules' own memo shows instead. Nothing is sent or applied for; Add to Plan puts the action on today's Plan."
      />
      <h2 id="memo-title" className="sr-only">
        This week&apos;s memo
      </h2>
      {now ? (
        <>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-3">
            {shortDate(now.forDate)}
            <Pill color={now.writer === "model" ? "var(--c-purple)" : "var(--c-grey)"}>{now.writer === "model" ? "AI, checked" : "Rules"}</Pill>
            {now.failed && <span>The AI draft was set aside: {now.failed[0]}.</span>}
          </p>
          <MemoBody m={now} plan />
        </>
      ) : (
        <p className="text-sm text-ink-3">No memo yet. Press Write now, or wait for Monday evening.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-sm min-h-11"
          disabled={pending}
          aria-busy={pending}
          onClick={() =>
            start(async () => {
              const r = await writeMemoNow();
              setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Done.") : r.error });
              router.refresh();
            })
          }
        >
          <Icon name="refresh" size={14} className={pending ? "motion-safe:animate-spin" : ""} /> {pending ? "Writing…" : "Write now"}
        </button>
        {note && (
          <p role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
            {note.text}
          </p>
        )}
      </div>
      {before.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-ink-2">Earlier memos ({before.length})</summary>
          <ul className="mt-2 grid gap-3">
            {before.map((m) => (
              <li key={m.forDate} className="rounded-lg border border-line p-3">
                <p className="mb-2 text-xs text-ink-3">
                  {shortDate(m.forDate)} · {m.writer === "model" ? "AI, checked" : "Rules"}
                </p>
                <MemoBody m={m} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
