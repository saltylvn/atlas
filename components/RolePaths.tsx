import Link from "next/link";
import { RUNG_LABEL } from "@/lib/domain/careerMap";
import { coverageNow, ROLE_DAYS, roleSummary, type Neighbor, type RolePath, type RoleRung } from "@/lib/domain/rolePaths";
import { pct, usd } from "@/components/MarketCharts";
import { CardHeader, Pill } from "@/components/ui";

// The Career Map by target role (lib/domain/rolePaths.ts): the comparison of your roles, and one
// role's path laid out as a ladder with its manager branch, ways in and where it leads.

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const money = (n: number | null) => (n === null ? "–" : usd(n));

/** Your roles side by side: where each starts, what it pays, how long to senior, and whether the data is enough. */
export function RoleCompare({ paths, selected }: { paths: readonly RolePath[]; selected: string }) {
  const rows = paths.map(roleSummary);
  return (
    <section className="card card-pad" aria-labelledby="compare-title">
      <CardHeader title="Your roles side by side" icon="chart" hint={`From postings matching each role's titles in the last ${ROLE_DAYS} days, at every level. Pay is the median of postings that state it. Tap a role to open its path.`} />
      <h2 id="compare-title" className="sr-only">
        Your roles side by side
      </h2>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[34rem] text-left text-xs">
          <thead className="text-ink-3">
            <tr>
              <th className="py-1.5 pr-2 font-medium">Role</th>
              <th className="py-1.5 pr-2 text-right font-medium">Postings</th>
              <th className="py-1.5 pr-2 text-right font-medium">Entry-level</th>
              <th className="py-1.5 pr-2 text-right font-medium">Entry pay</th>
              <th className="py-1.5 pr-2 text-right font-medium">Senior pay</th>
              <th className="py-1.5 text-right font-medium">Years to senior</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {rows.map((r, i) => (
              <tr key={r.role} className={r.role === selected ? "bg-surface-2" : ""}>
                <td className="py-2 pr-2">
                  <Link href={`/career/map?role=${encodeURIComponent(r.role)}#path`} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-ink hover:underline md:min-h-0">
                    <span className="font-mono text-ink-3">{i + 1}</span> {r.role}
                  </Link>
                  {r.thin && <span className="ml-1.5 text-ink-3">thin data</span>}
                </td>
                <td className="py-2 pr-2 text-right">{r.jobs.toLocaleString()}</td>
                <td className="py-2 pr-2 text-right">{r.entryJobs.toLocaleString()}</td>
                <td className="py-2 pr-2 text-right">{money(r.entryPay)}</td>
                <td className="py-2 pr-2 text-right">{money(r.seniorPay)}</td>
                <td className="py-2 text-right">{r.yearsToSenior ? `${r.yearsToSenior} yrs` : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RungCard({ r, mySkills }: { r: RoleRung; mySkills: readonly string[] }) {
  const you = coverageNow(r.skills, mySkills);
  return (
    <li className="min-w-0 rounded-lg border border-line p-3 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{RUNG_LABEL[r.level]}</p>
        <p className="tabular-nums text-ink-2">
          {r.jobs.toLocaleString()} {r.jobs === 1 ? "posting" : "postings"}
        </p>
      </div>
      {r.jobs === 0 ? (
        <p className="mt-2 text-ink-3">No postings at this level in the last {ROLE_DAYS} days.</p>
      ) : (
        <dl className="mt-2 space-y-1.5">
          <div>
            <dt className="text-ink-3">Titles employers use</dt>
            <dd className="break-words">{r.titles.map((t) => `${t.name}${t.n > 1 ? ` (${t.n})` : ""}`).join(" · ") || "–"}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Pay</dt>
            <dd className="tabular-nums">{r.payMedian === null ? "Not stated" : `${usd(r.payMedian)} median (${r.payN} state pay)`}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Experience asked</dt>
            <dd>{r.yearsMedian ? `${r.yearsMedian} ${r.yearsMedian === 1 ? "year" : "years"} median` : "Not stated"}</dd>
          </div>
          {r.newSkills.length > 0 && (
            <div>
              <dt className="text-ink-3">New at this level</dt>
              <dd>{r.newSkills.map((s) => `${s.name} (${pct(s.before)} → ${pct(s.share)})`).join(" · ")}</dd>
            </div>
          )}
          {r.skills.length > 0 && (
            <div>
              <dt className="text-ink-3">You, against its top skills</dt>
              <dd className="mt-0.5 flex flex-wrap gap-1">
                {you.have.map((s) => (
                  <Pill key={s} color="var(--c-green)">
                    ✓ {s}
                  </Pill>
                ))}
                {you.missing.map((s) => (
                  <Pill key={s} color="var(--c-grey)">
                    {s}
                  </Pill>
                ))}
              </dd>
            </div>
          )}
          {r.companies.length > 0 && (
            <div>
              <dt className="text-ink-3">Hiring</dt>
              <dd className="break-words">{r.companies.join(", ")}</dd>
            </div>
          )}
          {r.small && <p className="text-ink-3">Small sample: read as a hint.</p>}
        </dl>
      )}
    </li>
  );
}

function NeighborList({ title, items, empty, hint }: { title: string; items: readonly Neighbor[]; empty: string; hint: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line p-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-0.5 text-xs text-ink-3">{hint}</p>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-ink-3">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-xs">
          {items.map((n) => (
            <li key={n.name} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium text-ink">{n.name}</span>
              {n.target && <span className="chip">Your target</span>}
              <span className="text-ink-2 tabular-nums">
                {Math.round(n.similarity * 100)}% similar skills · {n.jobs.toLocaleString()} postings{n.payMedian ? ` · ${usd(n.payMedian)} median` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One role's path: the story, the ladder, the manager branch, the ways in and where it leads. */
export function RolePathCard({ p, mySkills, resume }: { p: RolePath; mySkills: readonly string[]; resume: { headline: string | null } | null }) {
  return (
    <section id="path" className="card card-pad scroll-mt-20" aria-labelledby={`role-${slug(p.role)}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id={`role-${slug(p.role)}`} className="h-display text-lg font-medium">
          {p.role}
        </h2>
        <span className="text-xs text-ink-2 tabular-nums">
          {p.jobs.toLocaleString()} postings in {ROLE_DAYS} days{p.unstated ? ` · ${p.unstated} state no level` : ""}
          {p.thin && <span className="ml-1 text-ink-3">· thin data, read as a hint</span>}
        </span>
      </div>
      <div className="mt-2 rounded-lg bg-surface-2 p-3 text-sm">
        <p className="mb-1 flex items-center gap-2 text-xs font-medium text-ink-2">
          How this path usually goes
          <span className="chip" title={p.story.writer === "model" ? "Written by the Career Mentor's AI model from the facts below, and checked: every number is in the facts." : "Written by rules from the facts below."}>
            {p.story.writer === "model" ? "✦ AI, checked" : "Rules"}
          </span>
        </p>
        <p className="text-ink">{p.story.text}</p>
      </div>
      {resume && (
        <p className="mt-2 rounded-lg border border-line px-3 py-2 text-xs text-ink-2 break-words">
          Your {p.role} resume: {resume.headline ? <span className="text-ink">&ldquo;{resume.headline}&rdquo;</span> : "not coached yet"} ·{" "}
          <Link href={`/career/resumes#coach-${slug(p.role)}`} className="font-medium text-brand hover:underline">
            Resume coach
          </Link>
        </p>
      )}

      <h3 className="mt-4 text-sm font-medium">The ladder</h3>
      <ol aria-label={`${p.role}: the levels`} className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {p.rungs.map((r) => (
          <RungCard key={r.level} r={r} mySkills={mySkills} />
        ))}
      </ol>
      {p.manager && (
        <div className="mt-2 rounded-lg border border-dashed border-line-strong p-3 text-xs">
          <p className="text-sm font-medium">Manager track</p>
          <p className="mt-1 text-ink-2 tabular-nums">
            {p.manager.jobs.toLocaleString()} postings{p.manager.payMedian ? ` · ${usd(p.manager.payMedian)} median` : ""}
            {p.manager.yearsMedian ? ` · ${p.manager.yearsMedian} years asked` : ""}
          </p>
          <p className="mt-1 break-words text-ink-2">{p.manager.titles.map((t) => t.name).join(" · ")}</p>
        </div>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <NeighborList title="Ways in" items={p.waysIn} hint="Roles whose entry-level postings ask for the most similar skills." empty="No neighboring role is close enough in the data yet." />
        <NeighborList title="Where it leads" items={p.leadsTo} hint="Roles whose senior postings build on this role's senior skills, paying at least as much." empty="No next role stands out in the data yet." />
      </div>
      <p className="mt-2 text-xs text-ink-3">
        Ways in and next roles are inferred from shared skills in job postings, not from people&apos;s real career moves. Postings say what each level asks for, not who moved where.
      </p>
    </section>
  );
}

/** The role picker: your roles in Target Roles order. */
export function RolePicker({ roles, selected }: { roles: readonly string[]; selected: string }) {
  return (
    <nav aria-label="Target role" className="flex flex-wrap gap-1.5">
      {roles.map((r, i) => (
        <Link key={r} href={`/career/map?role=${encodeURIComponent(r)}#path`} aria-current={r === selected ? "page" : undefined} className={`chip min-h-11 md:min-h-0 ${r === selected ? "border-brand-border bg-brand-soft text-ink" : ""}`}>
          <span className="font-mono text-ink-3">{i + 1}</span> {r}
        </Link>
      ))}
    </nav>
  );
}
