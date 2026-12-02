import { FitTags } from "@/components/FitTags";
import { shortDate } from "@/lib/domain/dates";
import { SLC_JOBS, type SaltLakeView } from "@/lib/domain/saltLake";
import { pct, usd } from "@/components/MarketCharts";
import { CardHeader, Empty, Pill } from "@/components/ui";

// Salt Lake City first (lib/domain/saltLake.ts): the Utah tab's jobs by area, the Salt Lake area
// first, and its jobs (10, then Show all), those in your roles at your level on top, agencies marked. Rules only.

const pay = (min: number | null, max: number | null) => (min !== null && max !== null ? (min === max ? usd(min) : `${usd(min)} to ${usd(max)}`) : null);

type Job = SaltLakeView["jobs"][number];

/** One job: the employer first so the list scans by company, then the title and its pills. */
function JobRow({ posting: p, atLevel, agency, fit }: Job) {
  return (
    <li className="py-2.5">
      <p className="text-xs font-medium text-ink-2">{p.company}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="min-w-0 basis-full text-sm font-medium break-words text-ink hover:underline sm:basis-auto">
          {p.title}
        </a>
        {atLevel && <Pill color="var(--c-career)">Your role, your level</Pill>}
        {agency && <Pill color="var(--c-grey)">Staffing agency</Pill>}
        {fit?.hidden && <Pill color="var(--c-red)">✕ Bad fit: {fit.reasons[0]}</Pill>}
      </div>
      {fit && <FitTags tags={fit.tags} />}
      <p className="mt-0.5 text-xs text-ink-3">{[p.city, pay(p.payMin, p.payMax), `first seen ${shortDate(p.firstSeen)}`].filter(Boolean).join(" · ")}</p>
    </li>
  );
}

export function SaltLakeFirst({ v, where }: { v: SaltLakeView; where: string }) {
  return (
    <section id="salt-lake" className="card card-pad scroll-mt-20" aria-labelledby="salt-lake-title">
      <CardHeader
        title="Salt Lake City first"
        icon="jobs"
        hint={`Utah jobs (${where}) by area, the Salt Lake area first: Salt Lake County and North Salt Lake. Its jobs follow, ${SLC_JOBS} at first: those in your target roles at your level on top, direct employers before staffing agencies. Seen in the last 7 days; areas come from the city a posting names.`}
      />
      <h2 id="salt-lake-title" className="sr-only">
        Salt Lake City first
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {v.areas.map((a) => (
          <li
            key={a.area}
            className={`rounded-lg border p-2.5 ${a.area === "salt-lake" ? "border-[var(--c-career)] bg-[color:color-mix(in_oklab,var(--c-career)_8%,var(--surface))]" : "border-line"}`}
          >
            <p className="text-xs text-ink-3">{a.label}</p>
            <p className="text-lg font-medium tabular-nums">{a.n.toLocaleString()}</p>
          </li>
        ))}
      </ul>
      {v.share !== null && <p className="mt-2 text-xs text-ink-3">The Salt Lake area has {pct(v.share)} of the Utah jobs here that name a city.</p>}

      <h3 className="eyebrow mt-4 mb-1.5">Newest in the Salt Lake area</h3>
      {v.jobs.length === 0 ? (
        <Empty>No Salt Lake area jobs in this view yet. The Scout reads Salt Lake City employers at every 2-hour sync.</Empty>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {v.jobs.slice(0, SLC_JOBS).map((j) => (
              <JobRow key={j.posting.fingerprint} {...j} />
            ))}
          </ul>
          {v.jobs.length > SLC_JOBS && (
            // Native disclosure: no client JS, keyboard and screen-reader friendly.
            <details className="group">
              <summary className="btn mt-2 inline-flex min-h-11 cursor-pointer list-none items-center text-sm">
                <span className="group-open:hidden">Show all {v.jobs.length.toLocaleString()}</span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {v.jobs.slice(SLC_JOBS).map((j) => (
                  <JobRow key={j.posting.fingerprint} {...j} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
