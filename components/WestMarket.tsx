import { CardHeader, Empty, Pill } from "@/components/ui";
import { RankedBars, StatTile, TableView, usd } from "@/components/MarketCharts";
import { shortDate } from "@/lib/domain/dates";
import { MIN_SAMPLE } from "@/lib/domain/marketSnapshot";
import { FAMILY_LABEL, SENIORITY_LABEL } from "@/lib/domain/techMarket";
import { SENIOR_PAY_FACTOR } from "@/lib/domain/careerAgent";
import { WEST_KIND_LABEL, WEST_STATES, type WestJob, type WestSnapshot } from "@/lib/domain/west";

// The Western U.S. tab of the Market page (lib/domain/west.ts holds every rule; this only shows it).

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const payText = (j: WestJob) => (j.payMin !== null && j.payMax !== null ? (j.payMin === j.payMax ? usd(j.payMin) : `${usd(j.payMin)} to ${usd(j.payMax)}`) : "Pay not stated");
const whereText = (j: WestJob) => (j.kind === "remote-us" ? "Anywhere in the U.S." : `${j.states.slice(0, 4).join(", ")}${j.states.length > 4 ? ` +${j.states.length - 4}` : ""}`);

export function WestMarket({ s }: { s: WestSnapshot }) {
  const target = s.target > 0 ? usd(s.target) : null;
  const out = s.leftOut;
  const none = s.states.filter((r) => r.jobs === 0).map((r) => r.name);
  const withJobs = s.states.length - none.length;
  const leftOut = [out.senior ? `${out.senior.toLocaleString()} senior, staff, lead or manager titles` : "", out.years ? `${out.years.toLocaleString()} asking for more than ${s.maxYears} years` : "", out.pay ? `${out.pay.toLocaleString()} with no level stated and pay far above your target` : "", out.intern ? `${out.intern.toLocaleString()} internships` : "", out.rules ? `${out.rules.toLocaleString()} hidden by your fit rules` : ""].filter(Boolean);

  if (s.found === 0 && out.otherFamily === 0)
    return (
      <section className="card card-pad">
        <Empty>No western jobs recorded yet. The Scout records them at the next 2-hour sync (Monday to Saturday, 6 AM to 4 PM).</Empty>
      </section>
    );

  return (
    <>
      <section aria-label="Headline figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Remote jobs at your level"
          value={s.total.toLocaleString()}
          note={`${s.byKind["in-state"] ? `${s.byKind["in-state"].toLocaleString()} in a western state, ` : ""}${s.byKind["remote-west"].toLocaleString()} remote for western states, ${s.byKind["remote-us"].toLocaleString()} remote anywhere in the U.S. Seen in the last 7 days.`}
          small={s.total < MIN_SAMPLE}
        />
        <StatTile
          label={target ? `At or above ${target}` : "State their pay"}
          value={(target ? s.atTarget : s.withPay).toLocaleString()}
          note={target ? `Of the ${s.withPay.toLocaleString()} that state pay, by the middle of the range. Your target is set in Settings.` : "Set a salary target in Settings to count the jobs that reach it."}
          small={s.withPay < MIN_SAMPLE}
        />
        <StatTile label="Median pay" value={s.payMedian === null ? "–" : usd(s.payMedian)} note={`Yearly, from the ${s.withPay.toLocaleString()} that state pay.`} small={s.withPay < MIN_SAMPLE} />
        <StatTile label="States with jobs" value={`${withJobs} of ${WEST_STATES.length}`} note={none.length ? `None yet in ${list(none)}.` : "Every western state has at least one."} />
      </section>

      <p className="-mt-2 px-1 text-xs text-ink-3">
        No senior roles: of {s.found.toLocaleString()} western postings in your kinds of role, {leftOut.length ? `${list(leftOut)} are left out` : "none had to be left out"}. {s.companies.toLocaleString()} companies are hiring at your level. Updated {shortDate(s.day)}.
      </p>

      <section className="card card-pad min-w-0" aria-label="Jobs by western state">
        <CardHeader title="Jobs by western state" icon="jobs" hint="Jobs at your level that name the state: on-site, hybrid, or remote and limited to it. A job that names two states counts in both." />
        <RankedBars rows={s.states.map((r) => ({ key: r.code, label: r.name, value: r.jobs, small: r.jobs > 0 && r.jobs < 5 }))} format={(v) => v.toLocaleString()} />
        <TableView
          caption="Pay by western state"
          head={["State", "Jobs", "State pay", "Median pay"]}
          rows={s.states.map((r) => [r.name, r.jobs.toLocaleString(), r.withPay.toLocaleString(), r.payMedian === null ? "–" : usd(r.payMedian)])}
        />
      </section>

      <section className="card card-pad min-w-0" aria-label="Jobs to look at">
        <CardHeader title="Jobs to look at" icon="jobs" hint={`${target ? `At or above ${target} first, then pay not stated, then below it.` : "Stated pay first."} A stated level comes first, then the newest. At most four from one company.`} />
        {s.jobs.length === 0 ? (
          <Empty>No western job at your level right now.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {s.jobs.map((j) => (
              <li key={j.fingerprint} className="py-2.5">
                <a href={j.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 flex-col justify-center gap-0.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2">
                  <span className="text-sm font-medium text-ink">
                    {j.title} <span className="font-normal text-ink-3">· {j.company}</span>
                  </span>
                  <span className="text-xs text-ink-2">
                    {payText(j)} · {whereText(j)} · {FAMILY_LABEL[j.family]} · {SENIORITY_LABEL[j.seniority]}
                    {j.yearsMin !== null ? ` · asks ${j.yearsMin}+ years` : ""} · first seen {shortDate(j.firstSeen)}
                  </span>
                </a>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {j.atTarget && <Pill color="var(--c-green)">At your target</Pill>}
                  <span className="chip">{WEST_KIND_LABEL[j.kind]}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {s.more > 0 && <p className="mt-3 text-xs text-ink-3">{s.more.toLocaleString()} more at your level are not listed.</p>}
      </section>

      <section className="card card-pad text-sm text-ink-2" aria-labelledby="west-how">
        <h2 id="west-how" className="font-medium text-ink">
          How this view is built
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
          <li>The West is the 13 Pacific and Mountain states: {list(s.states.map((r) => r.name).sort())}.</li>
          <li>A job counts when it names one of them, when it is remote and limited to Pacific or Mountain time, or when it is remote and open across the U.S. Jobs open beyond the U.S. are on the International tab.</li>
          <li>
            Only your kinds of role are shown{out.otherFamily ? ` (${out.otherFamily.toLocaleString()} western postings in other kinds are not)` : ""}, and nothing above your level. Most titles state no level, so a posting with no level and no years stated whose lowest pay is {SENIOR_PAY_FACTOR} times your target or more is read as senior.
          </li>
          <li>Jobs your fit rules hide are left out{out.rules ? ` (${out.rules.toLocaleString()} this week)` : ""}, the same as on every other job list. Change the rules on the Apply page.</li>
          <li>A sample, not a census. Sources: {s.sources.map((x) => `${x.name} (${x.n.toLocaleString()})`).join(", ") || "none yet"}.</li>
          {s.sources.some((x) => x.name === "Adzuna") && <li>Some pay and vacancy data is from Adzuna.</li>}
        </ul>
      </section>
    </>
  );
}
