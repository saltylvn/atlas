"use client";

import { useState, useTransition } from "react";
import { saveFitRules } from "@/app/actions/fitRules";
import { FIT_AREAS, FIT_AREA_LABEL, FIT_CATALOG, FIT_LEVELS, FIT_LEVEL_LABEL, type FitArea, type FitLevel, type FitRulesT } from "@/lib/domain/fitRules";
import { CardHeader } from "../ui";

// Good Fit / Bad Fit rules on Apply (lib/domain/fitRules.ts): per area, each item Must have, Prefer,
// Prefer to avoid or Never. Saved whole; Good fits, the Top 10, the brief, Market and the memo all use them.

export function FitRulesCard({ rules }: { rules: FitRulesT }) {
  const [draft, setDraft] = useState<FitRulesT>(rules);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (area: FitArea, item: string, level: FitLevel | null) =>
    setDraft((d) => {
      const next = { ...(d[area] ?? {}) };
      if (level) next[item] = level;
      else delete next[item];
      return { ...d, [area]: next };
    });
  return (
    <section id="fit-rules" className="card card-pad scroll-mt-20" aria-labelledby="fit-rules-title">
      <CardHeader
        title="Good Fit / Bad Fit rules"
        icon="settings"
        hint="Never hides a job; Must have hides it only when the posting names something else in that area (not listed is kept). Prefer ranks it higher, Prefer to avoid lower. Good fits, the Top 10, the brief, Market and the memo all use these."
      />
      <h2 id="fit-rules-title" className="sr-only">
        Good Fit and Bad Fit rules
      </h2>
      <div className="space-y-4">
        {FIT_AREAS.map((area) => {
          const mine = draft[area] ?? {};
          const free = FIT_CATALOG[area].filter((i) => !(i.name in mine));
          return (
            <fieldset key={area} className="space-y-2">
              <legend className="eyebrow mb-1">{FIT_AREA_LABEL[area]}</legend>
              {Object.entries(mine).map(([item, level]) => (
                <div key={item} className="flex flex-wrap items-center gap-2">
                  <span className="w-28 shrink-0 text-sm font-medium">{item}</span>
                  <div role="radiogroup" aria-label={`${item}: your rule`} className="flex flex-wrap gap-1">
                    {FIT_LEVELS.map((l) => (
                      <label key={l} className={`btn btn-sm min-h-11 cursor-pointer ${level === l ? "btn-primary" : "btn-ghost"}`}>
                        <input type="radio" className="sr-only" name={`${area}-${item}`} checked={level === l} onChange={() => set(area, item, l)} />
                        {FIT_LEVEL_LABEL[l]}
                      </label>
                    ))}
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm min-h-11" onClick={() => set(area, item, null)} aria-label={`Remove the rule for ${item}`}>
                    Remove
                  </button>
                </div>
              ))}
              {free.length > 0 && (
                <label className="flex items-center gap-2 text-sm text-ink-2">
                  Add
                  <select
                    className="field min-h-11 text-base sm:text-sm"
                    value=""
                    onChange={(e) => e.target.value && set(area, e.target.value, "prefer")}
                    aria-label={`Add a ${FIT_AREA_LABEL[area]} item`}
                  >
                    <option value="">Pick one…</option>
                    {free.map((i) => (
                      <option key={i.name} value={i.name}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary min-h-11"
          disabled={pending}
          aria-busy={pending}
          onClick={() =>
            start(async () => {
              const r = await saveFitRules(draft);
              setNote({ ok: r.ok, text: r.ok ? (r.message ?? "Saved.") : r.error });
            })
          }
        >
          {pending ? "Saving…" : "Save rules"}
        </button>
        {note && (
          <p role="status" className={`text-xs ${note.ok ? "text-ink-2" : "text-bad"}`}>
            {note.text}
          </p>
        )}
      </div>
    </section>
  );
}
