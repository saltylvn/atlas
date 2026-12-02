import Link from "next/link";
import { shortDate } from "@/lib/domain/dates";
import { READINESS_DAYS, type NorthStarProgress } from "@/lib/domain/northStarProgress";
import { CardHeader, Pill } from "@/components/ui";

// Overall growth: how close you are to the north star (lib/domain/northStarProgress.ts).

const k = (n: number) => `$${Math.round(n / 1000)}k`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line p-3">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="h-display mt-1 text-2xl font-medium tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-ink-2">{note}</p>
    </div>
  );
}

export function NorthStarCard({ p }: { p: NorthStarProgress }) {
  const r = p.readiness;
  const thisWeek = p.habits.weeks.at(-1)!;
  return (
    <section id="overall" className="card card-pad scroll-mt-20" aria-labelledby="overall-title">
      <CardHeader
        title="Overall growth"
        icon="growth"
        hint={`How close you are to a ${k(p.salary)}+ offer as an early-career engineer in your target roles, from postings seen in the last ${READINESS_DAYS} days and your own records. Rules only.`}
      />
      <h2 id="overall-title" className="sr-only">
        Overall growth
      </h2>
      <p className="mb-3 rounded-lg bg-surface-2 p-3 text-sm">
        <span className="font-medium">Next step: </span>
        {p.next}
      </p>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={`${k(p.salary)}+ jobs open to your level`} value={r.qualifying.toLocaleString()} note={`Of ${r.withPay.toLocaleString()} at your level in your roles that state pay.`} />
        <Stat label="Skills you cover" value={r.skills.length ? pct(r.coverage) : "–"} note={`Of what those ${k(p.salary)}+ postings ask for most.`} />
        <Stat label={`Applied to ${k(p.salary)}+ this month`} value={p.pipeline.applied.toLocaleString()} note={`${p.pipeline.replied} replied · ${p.pipeline.interviews} interviews · ${p.pipeline.offers} offers${p.pipeline.unknownPay ? ` · ${p.pipeline.unknownPay} with no pay stated` : ""}`} />
        <Stat label="This week's goals" value={`${thisWeek.done}/${thisWeek.set}`} note={p.habits.resumeScore === null ? "Done of set. Upload resumes to track their score." : `Done of set. Resumes score ${p.habits.resumeScore} on average.`} />
      </div>

      {r.skills.length > 0 && (
        <>
          <h3 className="eyebrow mt-4 mb-1.5">What {k(p.salary)}+ postings at your level ask for</h3>
          <ul className="flex flex-wrap gap-1.5">
            {r.skills.map((s) => (
              <li key={s.skill}>
                <Pill color={s.yours ? "var(--c-green)" : "var(--c-grey)"}>
                  {s.yours ? "✓ " : ""}
                  {s.skill} {pct(s.share)}
                </Pill>
              </li>
            ))}
          </ul>
        </>
      )}
      {p.gaps.length > 0 && (
        <p className="mt-3 text-sm text-ink-2 break-words">
          <span className="font-medium text-ink">🏗️ Build proof of next: </span>
          {p.gaps.map((g) => `${g.skill} (${pct(g.share)})`).join(", ")}.{" "}
          <Link href="/build" className="font-medium text-brand hover:underline">
            Plan it on Build
          </Link>
        </p>
      )}
      <h3 className="eyebrow mt-4 mb-1.5">Optimization habit: weekly goals</h3>
      <ol className="grid grid-cols-4 gap-2 text-center text-xs">
        {p.habits.weeks.map((w) => (
          <li key={w.week} className="rounded-lg border border-line p-2">
            <p className="text-ink-3">{shortDate(w.week)}</p>
            <p className="mt-0.5 font-medium tabular-nums">
              {w.done}/{w.set}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
