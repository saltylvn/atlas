"use client";

import { useState, useTransition } from "react";
import { addToGoodFits, topTenToPlan } from "@/app/actions/topTen";
import { Icon } from "../Icon";

// The Top 10's buttons (components/TopTen.tsx): Add to Plan on any job, Add to Good fits on a Market one.

type Result = { ok: true; message?: string } | { ok: false; error: string };

export function ActionButton({ label, busy, run }: { label: string; busy: string; run: () => Promise<Result> }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-sm min-h-11"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const r = await run();
            setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Done.") : r.error });
          })
        }
      >
        <Icon name="plus" size={14} /> {pending ? busy : label}
      </button>
      {note && (
        <span role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </span>
      )}
    </>
  );
}

export function AddJobToPlan({ title, company }: { title: string; company: string }) {
  return <ActionButton label="Add to Plan" busy="Adding…" run={() => topTenToPlan({ title, company })} />;
}

export function AddMarketToFits({ fingerprint }: { fingerprint: string }) {
  return <ActionButton label="Add to Good fits" busy="Adding…" run={() => addToGoodFits({ fingerprint })} />;
}
