import Link from "next/link";
import { FitTags } from "@/components/FitTags";
import { CardHeader, Empty, Pill } from "@/components/ui";
import type { RoleJobs as RoleJobsRow } from "@/lib/domain/roleJobs";
import {
  daysCollected,
  WINDOWS,
  type RoleWindows,
} from "@/lib/domain/roleWindows";
import { shortDate } from "@/lib/domain/dates";

// "Jobs by role" on the Market page: how many jobs are open for each target role, and,
// separately, the ones closest to your skills and experience (lib/domain/roleJobs.ts).

const WHERE = {
  remote: "Remote",
  utah: "Utah",
  elsewhere: "On-site elsewhere",
} as const;
const tone = (fit: number) =>
  fit >= 75 ? "var(--c-green)" : fit >= 50 ? "var(--c-blue)" : "var(--c-grey)";

function Count({
  label,
  value,
  note,
}: {
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="min-w-0 rounded-lg bg-surface-2 p-3">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="h-display text-xl font-medium tabular-nums">
        {value.toLocaleString()}
      </dd>
      <dd className="text-xs text-ink-3 break-words">{note}</dd>
    </div>
  );
}

export function RoleJobs({
  rows,
  windows,
  since,
  today,
  maxYears,
  years,
  skills,
}: {
  rows: RoleJobsRow[];
  windows: RoleWindows[];
  since: string | null;
  today: string;
  maxYears: number;
  years: number | null;
  skills: number;
}) {
  return (
    <section className="card card-pad min-w-0" aria-labelledby="role-jobs">
      <CardHeader
        title="Jobs by role"
        icon="jobs"
        hint={`For each target role: how many jobs are open across the U.S. market (seen in the last 7 days), and the ${rows[0]?.matches.length || 3} closest to you. Closeness: the skills it asks for that you have (70) and the years it asks against your ${years ?? "unset"} (30). Only jobs at your level: no senior titles, no more than ${maxYears} years asked.`}
      />
      <h2 id="role-jobs" className="sr-only">
        Jobs by role
      </h2>
      {rows.length === 0 ? (
        <Empty>
          Add your roles on <Link href="/career/roles">Target Roles</Link>.
        </Empty>
      ) : (
        <div className="space-y-4">
          {(skills === 0 || years === null) && (
            <p className="rounded-lg border border-line p-3 text-sm text-ink-2">
              {skills === 0
                ? "No skills marked as yours yet: tick them on "
                : ""}
              {skills === 0 && <Link href="/growth">Growth</Link>}
              {skills === 0 && years === null ? ". " : ""}
              {years === null
                ? "Your years of experience are not set: add them to the answer bank on "
                : ""}
              {years === null && (
                <Link href="/career/setup#answers">Setup</Link>
              )}
              . Closeness is more accurate with both.
            </p>
          )}
          {rows.map((r) => (
            <article
              key={r.role}
              className="rounded-xl border border-line p-3 md:p-4"
            >
              <h3 className="h-display font-medium break-words">{r.role}</h3>
              <dl className="mt-2 grid grid-cols-3 gap-2">
                <Count label="Open" value={r.all} note="any level" />
                <Count
                  label="At your level"
                  value={r.atLevel}
                  note={`up to ${maxYears} years`}
                />
                <Count
                  label="You could work"
                  value={r.workable}
                  note="remote or Utah"
                />
              </dl>
              {(() => {
                const w = windows.find((x) => x.role === r.role);
                if (!w) return null;
                return (
                  <>
                    <h4 className="eyebrow mt-4 mb-2">New postings</h4>
                    <dl className="grid grid-cols-3 gap-2">
                      {WINDOWS.map((win) => (
                        <Count
                          key={win.id}
                          label={win.label}
                          value={w[win.id]}
                          note={
                            since && daysCollected(today, since) < win.days
                              ? `since ${shortDate(since)}`
                              : `last ${win.days} days`
                          }
                        />
                      ))}
                    </dl>
                    {w.pace && (
                      <p className="mt-2 text-sm text-ink-2 break-words">
                        {w.pace}
                      </p>
                    )}
                  </>
                );
              })()}
              {r.hiddenByRules > 0 && (
                <p className="mt-2 text-xs text-ink-3">
                  {r.hiddenByRules.toLocaleString()} hidden by your rules
                </p>
              )}
              <h4 className="eyebrow mt-4 mb-2">
                Closest to your skills and experience
              </h4>
              {r.matches.length === 0 ? (
                <p className="text-sm text-ink-3">
                  None at your level this week.
                </p>
              ) : (
                <ol className="space-y-2">
                  {r.matches.map((j) => (
                    <li
                      key={j.url}
                      className="rounded-lg border border-line p-3"
                    >
                      <div className="flex flex-wrap items-start gap-2">
                        <a
                          href={j.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 text-sm font-medium break-words hover:underline"
                        >
                          {j.title}{" "}
                          <span className="font-normal text-ink-2">
                            at {j.company}
                          </span>
                        </a>
                        <Pill color={tone(j.fit)}>{`${j.fit}% match`}</Pill>
                        {j.agency && (
                          <Pill color="var(--c-grey)">Staffing agency</Pill>
                        )}
                      </div>
                      {j.ruleFit && <FitTags tags={j.ruleFit.tags} />}
                      <p className="mt-1 text-xs text-ink-3 break-words">
                        {[
                          WHERE[j.where],
                          j.pay,
                          j.yearsMin === null
                            ? "years not stated"
                            : `asks ${j.yearsMin}+ years`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {j.asked > 0 ? (
                        <p className="mt-1 text-xs break-words">
                          <span className="text-ink-2">
                            You have:{" "}
                            {j.have.length
                              ? j.have.join(", ")
                              : "none of its skills"}
                          </span>
                          {j.missing.length > 0 && (
                            <span className="text-ink-3">{` · Missing: ${j.missing.join(", ")}`}</span>
                          )}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-ink-3">
                          No skills listed in the posting.
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
