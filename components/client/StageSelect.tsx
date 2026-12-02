"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveCareerStage } from "@/app/actions/resumes";
import { CAREER_STAGES, STAGE_LABEL, type CareerStage } from "@/lib/domain/levelPolicy";

/** The career stage in "Your targets": change it and every job list follows. Saved at once. */
export function StageSelect({ stage }: { stage: CareerStage }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [on, setOn] = useState(stage);
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="your-targets-stage" className="text-xs text-ink-3">
        Career stage
      </label>
      <select
        id="your-targets-stage"
        className="field min-h-11 w-auto text-base sm:text-sm"
        value={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as CareerStage;
          const before = on;
          setOn(next);
          setNote("");
          start(async () => {
            const out = await saveCareerStage({ stage: next });
            if (out.ok) {
              setNote("Saved");
              router.refresh();
            } else {
              setOn(before);
              setNote(out.error);
            }
          });
        }}
      >
        {CAREER_STAGES.map((s) => (
          <option key={s} value={s}>
            {STAGE_LABEL[s]}
          </option>
        ))}
      </select>
      <span role="status" className="text-xs text-ink-3">
        {note}
      </span>
    </div>
  );
}
