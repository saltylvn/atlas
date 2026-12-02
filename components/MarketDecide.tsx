import { fitRank } from "@/lib/domain/itPositioning";
import { FitRank } from "@/components/ui";
import Link from "next/link";
import { CardHeader, Empty, Pill } from "@/components/ui";
import { shortDate } from "@/lib/domain/dates";
import { DECIDE_MIN_APPLIED, rankDecide, VERDICT_LABEL, type DecideRow, type Verdict } from "@/lib/domain/marketDecide";

// "Decide", at the top of the Market page: your target roles ranked by opportunity, with a
// verdict and the numbers behind it, and what changed this week (lib/domain/marketDecide.ts).
// Every figure is computed by rules from the Analyst's report and your own applications.

const TONE: Record<Verdict, string> = { prioritize: "var(--c-green)", keep: "var(--c-blue)", reconsider: "var(--c-warn)", thin: "var(--c-grey)" };
const k = (n: number) => `$${Math.round(n / 1000)}k`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-ink-3 break-words">{note}</dd>}
    </div>
  );
}

export function MarketDecide({ rows, note, changes, forDate, target }: { rows: DecideRow[]; note: string | null; changes: string[]; forDate: string | null; target: number }) {
  const ranked = rankDecide(rows);
  return (
    <section className="card card-pad min-w-0" aria-labelledby="decide">
      <CardHeader
        title="Decide: which roles to prioritize"
        icon="sparkle"
        hint={`Your target roles, best opportunity first. The score (0 to 100) weighs the openings you could work 35, your skill coverage 25, pay against your ${k(target)} target 20, this week's trend 10 and your reply rate 10. Rules only, no AI.${forDate ? ` From the Analyst's report of ${shortDate(forDate)}.` : ""}`}
      />
      <h2 id="decide" className="sr-only">
        Decide: which roles to prioritize
      </h2>
      {!forDate ? (
        <Empty>No market report yet. The Analyst writes one at its daily run; press Update now on Target Roles to run it today.</Empty>
      ) : rows.length === 0 ? (
        <Empty>
          Add your roles on <Link href="/career/roles">Target Roles</Link> to see how they compare.
        </Empty>
      ) : (
        <>
          {changes.length > 0 && (
            <div className="mb-4 rounded-lg border border-line bg-surface-2 p-3">
              <h3 className="eyebrow mb-1">What changed this week</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {changes.map((c) => (
                  <li key={c} className="break-words">
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {note && <p className="mb-3 rounded-lg border border-line p-3 text-sm break-words">{note}</p>}
          <ol className="space-y-3">
            {ranked.map((r, i) => (
              <li key={r.role} className="rounded-xl border border-line p-3 md:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Best fit first; a role with too little data to score has no place. */}
                  {r.verdict !== "thin" && <FitRank label={fitRank(i + 1)} best={i === 0} />}
                  {/* Phone: the role name gets its own full row above the rank and score, so it is never
                      squeezed into a one-letter column. Wider: one row, the name taking what is left (12rem at least). */}
                  <h3 className="h-display order-first basis-full font-medium break-words sm:order-none sm:min-w-[12rem] sm:flex-[1_1_12rem]">{r.role}</h3>
                  <span className="text-xs text-ink-3">{`#${r.rank} on your list`}</span>
                  {r.verdict !== "thin" && <span className="text-sm font-medium tabular-nums">{`${r.score} / 100`}</span>}
                  <Pill color={TONE[r.verdict]}>{VERDICT_LABEL[r.verdict]}</Pill>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
                  <Stat label="Openings you could work" value={r.reachable.toLocaleString()} note={`of ${r.postings.toLocaleString()} in 30 days`} />
                  <Stat label="This week" value={`${r.thisWeek} new`} note={r.change === null ? `${r.lastWeek} last week` : `${r.change > 0 ? "+" : ""}${pct(r.change)} vs ${r.lastWeek} last week`} />
                  <Stat label="Median pay" value={r.payMedian === null ? "–" : k(r.payMedian)} note={r.payGap === null ? "no posting states pay" : `${r.payGap >= 0 ? `${k(r.payGap)} over` : `${k(-r.payGap)} under`} target · ${r.payListed} postings`} />
                  <Stat label="Your skill coverage" value={pct(r.coverage)} note="of what its postings ask" />
                  <Stat label="Your replies" value={r.replyRate === null ? "–" : pct(r.replyRate)} note={r.replyRate === null ? `needs ${DECIDE_MIN_APPLIED} applications a week old (${r.applied} so far)` : `${r.replies} of ${r.applied} applications`} />
                </dl>
                <p className="mt-3 text-sm text-ink-2 break-words">{r.reason}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-ink-3">
            A verdict is a suggestion from the numbers; you set the order on <Link href="/career/roles">Target Roles</Link>.
          </p>
        </>
      )}
    </section>
  );
}
