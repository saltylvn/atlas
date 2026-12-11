import Link from "next/link";
import { Icon } from "@/components/Icon";
import { CardHeader } from "@/components/ui";
import { AddJobToPlan } from "@/components/client/TopTenActions";
import { AddFollowUpToPlan, AddPrepToPlan } from "@/components/client/PlanButtons";
import { APPROVALS_HREF } from "@/components/ApprovalQueue";
import { localDate, localTime, shortDate } from "@/lib/domain/dates";
import type { HuntToday as Hunt } from "@/lib/domain/huntToday";

// "Job hunt today" on Today (30 Nov 2026): what to apply to, which interviews are coming and
// whether prep is on the Plan, which applications are due a follow-up, and who you know at those
// companies. A line or an Add to Plan button is the most it does: nothing is sent or applied for.
// A follow-up the hourly sync already drafted links to the Apply Queue instead of offering Add to Plan.

const H = "text-xs font-medium text-ink-3";

export function HuntToday({ hunt, timeZone, topFailed = false }: { hunt: Hunt; timeZone: string; topFailed?: boolean }) {
  return (
    <section className="card card-pad border-l-4" style={{ borderLeftColor: "var(--c-career)" }} aria-labelledby="hunt-today">
      <CardHeader title="Job hunt today" icon="sparkle" />
      <h2 id="hunt-today" className="sr-only">
        Job hunt today
      </h2>
      {hunt.empty && !topFailed ? (
        <p className="text-sm text-ink-3">Nothing to chase today. The Scout adds jobs at every sync.</p>
      ) : (
        <div className="space-y-4">
          {topFailed && <p className="text-sm text-ink-3">Couldn&apos;t load your Top 10 just now.</p>}
          {hunt.apply.length > 0 && (
            <div>
              <p className={H}>
                Apply to these · {hunt.appliedToday} of {hunt.goal} applied today
              </p>
              <ol className="mt-1 space-y-2">
                {hunt.apply.map((j, i) => (
                  <li key={j.id} className="flex items-start gap-3">
                    <span className="w-5 shrink-0 pt-0.5 text-right text-sm font-medium text-ink-3 tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink-2">{j.company}</p>
                      <p className="text-sm font-medium break-words">{j.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <AddJobToPlan title={j.title} company={j.company} />
                        {j.url && (
                          <a href={j.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm min-h-11">
                            <Icon name="external" size={14} /> Open
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {hunt.interviews.length > 0 && (
            <div>
              <p className={H}>Interviews this week</p>
              <ul className="mt-1 space-y-2">
                {hunt.interviews.map((iv) => (
                  <li key={iv.interviewId}>
                    <p className="text-sm break-words">
                      <span className="font-medium">
                        {iv.company} · {iv.round}
                      </span>{" "}
                      <span className="text-ink-2">{[iv.role, `${shortDate(localDate(new Date(iv.start), timeZone))} at ${localTime(new Date(iv.start), timeZone)}`].filter(Boolean).join(", ")}</span>
                    </p>
                    {iv.prepOnPlan ? (
                      <p className="text-xs text-ink-2">Prep is on your Plan.</p>
                    ) : (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <AddPrepToPlan interviewId={iv.interviewId} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {hunt.followUps.length > 0 && (
            <div>
              <p className={H}>Follow up</p>
              <ul className="mt-1 space-y-2">
                {hunt.followUps.map((f) =>
                  f.draft ? (
                    <li key={f.id}>
                      <Link data-apply-queue href={APPROVALS_HREF} className="inline-flex min-h-11 items-center text-sm break-words hover:underline sm:min-h-0">
                        <span>
                          <span className="font-medium">{f.company}</span>: <span className="text-ink-2">a follow-up draft is waiting</span>
                        </span>
                      </Link>
                    </li>
                  ) : (
                    <li key={f.id}>
                      <p className="text-sm break-words">
                        <span className="font-medium">{f.company}</span> <span className="text-ink-2">{f.role}</span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <AddFollowUpToPlan applicationId={f.id} />
                      </div>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
          {hunt.referrals.length > 0 && (
            <div>
              <p className={H}>Ask for a referral</p>
              <ul className="mt-1 space-y-1">
                {hunt.referrals.map((r) => (
                  <li key={`${r.contactId}-${r.jobId}`}>
                    <Link href="/people" className="inline-flex min-h-11 items-center text-sm break-words hover:underline sm:min-h-0">
                      {r.name} at {r.company} for {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
