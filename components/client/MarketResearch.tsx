"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { researchNow, setResearchModules } from "@/app/actions/market";
import { MODULES, type ModuleId, type Signal } from "@/lib/domain/marketResearch";
import { Icon } from "../Icon";
import { Pill } from "../ui";

// The Market Researcher's card on Market (lib/domain/marketResearch.ts): choose what it focuses on,
// run it now, and read this week's signals.

const KIND: Record<Signal["kind"], { label: string; color: string }> = {
  caution: { label: "Caution", color: "var(--c-red)" },
  pay: { label: "Pay", color: "var(--c-career)" },
  title: { label: "New title", color: "var(--c-indigo)" },
  growth: { label: "Growth", color: "var(--c-green)" },
  hiring: { label: "Hiring", color: "var(--c-teal)" },
  news: { label: "News", color: "var(--c-grey)" },
};

export function ResearchModules({ chosen }: { chosen: ModuleId[] }) {
  const router = useRouter();
  const [on, setOn] = useState(new Set(chosen));
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const toggle = (id: ModuleId) => {
    const next = new Set(on);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOn(next);
    start(async () => {
      const r = await setResearchModules([...next]);
      setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Saved.") : r.error });
    });
  };
  return (
    <div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-ink-2">What it focuses on (each runs every Monday; all free)</legend>
        <ul className="grid gap-2 md:grid-cols-2">
          {MODULES.map((m) => (
            <li key={m.id}>
              <label className="flex min-h-11 cursor-pointer gap-2 rounded-lg border border-line p-2.5 has-[:checked]:border-[var(--c-career)]">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={on.has(m.id)} onChange={() => toggle(m.id)} disabled={pending} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-xs text-ink-2">{m.what}</span>
                  <span className="block text-xs text-ink-3">
                    {m.source} · {m.cost}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm min-h-11"
          disabled={pending || on.size === 0}
          aria-busy={pending}
          onClick={() =>
            start(async () => {
              const r = await researchNow();
              setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Done.") : r.error });
              router.refresh();
            })
          }
        >
          <Icon name="refresh" size={14} className={pending ? "motion-safe:animate-spin" : ""} /> {pending ? "Researching…" : "Research now"}
        </button>
        {note && (
          <p role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
            {note.text}
          </p>
        )}
      </div>
    </div>
  );
}

export function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0) return <p className="text-sm text-ink-3">No signals yet. Press Research now, or wait for Monday evening.</p>;
  return (
    <ul className="divide-y divide-line">
      {signals.map((s, i) => (
        <li key={`${s.module}-${i}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 py-2 text-sm">
          <Pill color={KIND[s.kind].color}>{KIND[s.kind].label}</Pill>
          <span className="text-xs font-medium text-ink-2">{s.about}</span>
          <span className="w-full min-w-0 break-words sm:w-auto sm:flex-1">
            {s.url ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                {s.text}
              </a>
            ) : (
              s.text
            )}
          </span>
          <span className="text-xs text-ink-3">{s.source}</span>
        </li>
      ))}
    </ul>
  );
}
