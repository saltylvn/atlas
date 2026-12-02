import { fitRank, ODDS_DAYS, WEIGHTS, type CertValue, type FamilyOdds } from "@/lib/domain/itPositioning";
import { pct, usd } from "@/components/MarketCharts";
import { CardHeader, FitRank, Pill } from "@/components/ui";

// Where to aim across IT (lib/domain/itPositioning.ts): every IT family ranked by your odds of an
// offer at your target and level, and what certifications are worth. Rules only.

export function ItPositioning({ odds, certs, line, target, maxYears }: { odds: FamilyOdds[]; certs: { certs: CertValue[]; base: number; payMedian: number | null }; line: string; target: number; maxYears: number }) {
  const k = `$${Math.round(target / 1000)}k`;
  return (
    <section id="aim" className="card card-pad scroll-mt-20" aria-labelledby="aim-title">
      <CardHeader
        title="Where to aim across IT"
        icon="growth"
        hint={`Every IT engineering family, best odds first, from postings seen in the last ${ODDS_DAYS} days that are open to your level (no senior titles, up to ${maxYears} years asked). Score: openings at your level ${WEIGHTS.openings}, pay reaching ${k} ${WEIGHTS.pay}, your skill coverage ${WEIGHTS.skills}, remote share ${WEIGHTS.remote}. Rules only.`}
      />
      <h2 id="aim-title" className="sr-only">
        Where to aim across IT
      </h2>
      <p className="mb-3 rounded-lg bg-surface-2 p-3 text-sm">{line}</p>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[46rem] text-left text-xs">
          <thead className="text-ink-3">
            <tr>
              <th className="py-1.5 pr-2 font-medium">IT family</th>
              <th className="py-1.5 pr-2 text-right font-medium">Score</th>
              <th className="py-1.5 pr-2 text-right font-medium">At your level</th>
              <th className="py-1.5 pr-2 text-right font-medium">Median pay</th>
              <th className="py-1.5 pr-2 text-right font-medium">Reach {k}</th>
              <th className="py-1.5 pr-2 text-right font-medium">Remote</th>
              <th className="py-1.5 font-medium">Most asked skills (✓ yours)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {odds.map((o, i) => (
              <tr key={o.family}>
                <td className="py-2 pr-2">
                  <span className="mr-1.5">
                    <FitRank label={fitRank(i + 1)} best={i === 0} />
                  </span>
                  <span className="font-medium text-ink">{o.label}</span>
                  {o.thin && <span className="ml-1.5 text-ink-3">thin data</span>}
                </td>
                <td className="py-2 pr-2 text-right font-medium">{o.score}</td>
                <td className="py-2 pr-2 text-right">
                  {o.atLevel.toLocaleString()} <span className="text-ink-3">of {o.all.toLocaleString()}</span>
                </td>
                <td className="py-2 pr-2 text-right">{o.payMedian === null ? "–" : usd(o.payMedian)}</td>
                <td className="py-2 pr-2 text-right">{o.reach === null ? "–" : pct(o.reach)}</td>
                <td className="py-2 pr-2 text-right">{o.atLevel ? pct(o.remoteShare) : "–"}</td>
                <td className="py-2 font-sans">
                  {o.skills.length ? o.skills.map((s) => `${s.yours ? "✓ " : ""}${s.skill}`).join(", ") : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="eyebrow mt-4 mb-1.5">What certifications are worth at your level</h3>
      {certs.certs.length === 0 ? (
        <p className="text-sm text-ink-3">No certification is named in 3 or more postings at your level yet.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {certs.certs.map((c) => (
            <li key={c.cert} className="rounded-lg border border-line p-2.5 text-xs">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {c.cert}
                <Pill color="var(--c-grey)">
                  {c.n} postings · {pct(c.share)}
                </Pill>
              </p>
              <p className="mt-1 text-ink-2">
                {c.payMedian !== null ? `Median pay ${usd(c.payMedian)}${certs.payMedian ? ` against ${usd(certs.payMedian)} for all at your level` : ""}.` : "Too few state pay to compare."} Named most in {c.families.join(" and ")}.
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-ink-3">
        From {certs.base.toLocaleString()} postings at your level with a description. Postings that name a certification can pay differently for other reasons (the kind of role, the employer), so read the pay as a signal, not a promise. Job data includes Adzuna.
      </p>
    </section>
  );
}
