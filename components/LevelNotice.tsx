import { ClearAboveLevel } from "@/components/client/ClearAboveLevel";
import { CardHeader, Pill } from "@/components/ui";
import { levelRule, type CareerStage } from "@/lib/domain/levelPolicy";
import { splitAbove, type QueuedLevel } from "@/lib/domain/scoutFocus";

// Your level rule on the Apply page (lib/domain/levelPolicy.ts): what every agent works to, and the
// queued jobs that break it. Atlas never clears them on its own; one press does. The button offers
// only what the sweep clears (splitAbove); the rest are listed for you to reject in the queue.

function Jobs({ rows }: { rows: QueuedLevel[] }) {
  return (
    <>
      <ul className="space-y-1 text-sm">
        {rows.slice(0, 8).map((l) => (
          <li key={l.kitId} className="break-words">
            <span className="font-medium">{l.title}</span>
            <span className="block text-xs text-ink-3">{l.verdict.why}</span>
          </li>
        ))}
      </ul>
      {rows.length > 8 && <p className="text-xs text-ink-3">And {rows.length - 8} more.</p>}
    </>
  );
}

export function LevelNotice({ levels, maxYears, stage }: { levels: QueuedLevel[]; maxYears: number; stage: CareerStage }) {
  const { clear, keep } = splitAbove(levels);
  const above = clear.length + keep.length;
  const check = levels.filter((l) => l.verdict.fit === "check").length;
  return (
    <section className="card card-pad" aria-labelledby="level-rule">
      <CardHeader title="Your level" icon="shield" hint="One rule every bot and agent works to: the Scout's matches, the Top 10, the Career Mentor, the Tailor, the Researcher and Claude. Each night, jobs above it are cleared from Good fits and the Apply Queue on their own. Change the career stage on Your targets above, and the years limit in Settings." />
      <h2 id="level-rule" className="sr-only">
        Your level
      </h2>
      <p className="text-sm text-ink-2">{levelRule(maxYears, stage)}</p>
      {above > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm">
            <Pill color="var(--c-warn)">{`${above} above your level`}</Pill> in your Apply Queue. {above === 1 ? "It is" : "They are"} left out of the Top 10.
          </p>
          {clear.length > 0 && (
            <>
              <Jobs rows={clear} />
              <ClearAboveLevel count={clear.length} />
            </>
          )}
          {keep.length > 0 && (
            <>
              <p className="text-xs text-ink-3">{`Left out of the Top 10 and not cleared: ${keep.length === 1 ? "reject it" : "reject them"} yourself in the queue.`}</p>
              <Jobs rows={keep} />
            </>
          )}
        </div>
      ) : (
        <p className="mt-2 text-xs text-ink-3">Nothing in your queue is above your level.{check > 0 ? ` ${check} job${check === 1 ? " says" : "s say"} Level not stated: no level in the title and no years asked. Check the posting before applying.` : ""}</p>
      )}
    </section>
  );
}
