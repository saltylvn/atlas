"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { coachMyResumes, saveCareerStage } from "@/app/actions/resumes";
import { CAREER_STAGES, STAGE_LABEL, type CareerStage } from "@/lib/domain/resumeCoach";
import { Icon } from "../Icon";

/** The career stage you target: Entry level, Early career, Mid level or Senior. Saved at once. */
export function StageToggle({ stage }: { stage: CareerStage }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [on, setOn] = useState(stage);
  const [note, setNote] = useState("");
  const tab = (active: boolean) => `flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${active ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line-strong)]" : "text-ink-2 hover:text-ink"}`;
  return (
    <div className="flex flex-col gap-1">
      <div role="radiogroup" aria-label="Career stage you are targeting" className="inline-flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
        {CAREER_STAGES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={on === s}
            disabled={pending}
            className={tab(on === s)}
            onClick={() => {
              setOn(s);
              start(async () => {
                const out = await saveCareerStage({ stage: s });
                setNote(out.ok ? (out.message ?? "") : out.error);
                if (out.ok) router.refresh();
              });
            }}
          >
            {STAGE_LABEL[s]}
          </button>
        ))}
      </div>
      {note && (
        <p role="status" className="text-xs text-ink-3">
          {note}
        </p>
      )}
    </div>
  );
}

/** "Coach me": headlines, skills to list and edits for every uploaded resume. */
export function CoachButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn btn-primary btn-sm min-h-11"
        disabled={disabled || pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const out = await coachMyResumes();
            setNote(out.ok ? { ok: true, text: out.message ?? "Coached." } : { ok: false, text: out.error });
            if (out.ok) router.refresh();
          })
        }
      >
        <Icon name="sparkle" size={14} /> {pending ? "Coaching… up to a minute" : "Coach me"}
      </button>
      {note && (
        <p role="status" className={`max-w-sm text-right text-xs break-words ${note.ok ? "text-ink-2" : "text-bad"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
