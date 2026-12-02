import Link from "next/link";
import { CardHeader, Pill } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { FitTags } from "@/components/FitTags";
import { MatchButtons } from "@/components/client/CareerActions";
import { AddJobToPlan, AddMarketToFits } from "@/components/client/TopTenActions";
import { shortDate } from "@/lib/domain/dates";
import { shownWhy, TOP_SOURCE_LABEL, TOP_TEN, type TopJob } from "@/lib/domain/topTen";

// The Top 10 to apply to (lib/domain/topTen.ts): best fit first, from your Apply Queue, Good fits
// and Market, each with its details, fit tags, the rules' reasons, its role on Market, and the
// Mentor's note when it has one. Replaces "Apply to these 5 today" (30 Nov 2026).

export const TOP_TEN_ID = "top-ten";

export function TopTen({ jobs, pool, hidden, notes = {} }: { jobs: TopJob[]; pool: number; hidden: number; notes?: Record<string, string> }) {
  return (
    <section id={TOP_TEN_ID} className="card card-brand card-pad scroll-mt-20" aria-labelledby="top-ten-title">
      <CardHeader
        title={`Apply to these ${TOP_TEN}`}
        icon="sparkle"
        hint="Best fit first, from your Apply Queue, Good fits and Market (your target roles, at your level, seen this week). Ranked by fit score, level, freshness, your fit rules and how strong the role is on Market. Jobs your rules hide are left out."
      />
      <h2 id="top-ten-title" className="sr-only">
        Apply to these ten
      </h2>
      {jobs.length === 0 ? (
        <p className="text-sm text-ink-3">No jobs fit right now{hidden ? `; ${hidden} are hidden by your rules` : ""}. The Scout adds more at every sync.</p>
      ) : (
        <ol className="space-y-2">
          {jobs.map((j, i) => (
            <li key={j.id} className="rounded-lg border border-line bg-surface p-3">
              <div className="flex items-start gap-3">
                <span className="w-5 shrink-0 text-right text-sm font-medium text-ink-3 tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink-2">{j.company}</p>
                  <a href={j.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium break-words text-ink hover:underline">
                    {j.title}
                  </a>
                  <p className="mt-0.5 text-xs text-ink-3">
                    {[j.place, j.pay, j.level, j.years !== null ? `${j.years}+ years` : null, j.postedAt ? `posted ${shortDate(j.postedAt.slice(0, 10))}` : null, j.from].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Pill color={j.source === "market" ? "var(--c-grey)" : "var(--c-career)"}>{TOP_SOURCE_LABEL[j.source]}</Pill>
                    {j.role && <Pill color="var(--c-career)">{j.role}</Pill>}
                  </div>
                  <FitTags tags={j.fit.tags} />
                  {j.referral && (
                    <p className="mt-1.5 text-xs font-medium text-ink">
                      <Link href="/people" className="inline-flex min-h-11 items-center hover:underline sm:min-h-0">
                        You know {j.referral.name} there
                      </Link>
                    </p>
                  )}
                  {shownWhy(j).length > 0 && <p className="mt-1.5 text-xs text-ink-2">{shownWhy(j).join(" · ")}</p>}
                  {j.fit.reasons.length > 0 && <p className="text-xs text-ink-3">{j.fit.reasons.join(" · ")}</p>}
                  {j.market.length > 0 && (
                    <p className="mt-1 text-xs text-ink-2">
                      <span className="font-medium">Market: </span>
                      {j.market.join(" ")}
                    </p>
                  )}
                  {notes[j.id] && (
                    <p className="mt-1 text-xs text-ink-2">
                      <span className="font-medium" style={{ color: "var(--c-ai)" }}>
                        Mentor:{" "}
                      </span>
                      {notes[j.id]}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {j.source === "fit" && j.matchId && <MatchButtons id={j.matchId} rating={j.rating ?? 0} queued={false} />}
                    {j.source === "market" && j.fingerprint && <AddMarketToFits fingerprint={j.fingerprint} />}
                    <AddJobToPlan title={j.title} company={j.company} />
                    <a href={j.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm min-h-11">
                      <Icon name="external" size={14} /> Open
                    </a>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {jobs.length > 0 && (jobs.length < TOP_TEN || hidden > 0) && (
        <p className="mt-2 text-xs text-ink-3">
          {pool} job{pool === 1 ? "" : "s"} fit today{hidden ? `; ${hidden} hidden by your rules` : ""}.
        </p>
      )}
      <p className="mt-2 text-xs text-ink-3">When you have applied, press I submitted it on the job in your Apply Queue below.</p>
    </section>
  );
}
