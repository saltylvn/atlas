import Link from "next/link";
import { careerPrefs } from "@/lib/agents/career";
import { getContext } from "@/lib/context";
import { CAREER_DIRECTION, marketNamesFor } from "@/lib/domain/careerDirection";
import { roleTitles } from "@/lib/domain/similarTitles";
import { ResumeLink } from "@/components/ResumeLink";
import { RoleOutlookCard } from "@/components/RoleOutlookCard";
import { Icon } from "@/components/Icon";
import { CardHeader, Empty, PageHeader, Pill, timeAgo } from "@/components/ui";

export const metadata = { title: "Roles and resumes" };

const COLORS = ["var(--c-indigo)", "var(--c-slate)", "var(--c-brown)", "var(--c-blue)", "var(--c-green)", "var(--c-grey)"];

/** Your career direction (Fable, Nov 2026): the market roles and skills to lead with. */
function CareerDirection({ roles }: { roles: string[] }) {
  const d = CAREER_DIRECTION;
  return (
    <section id="direction" className="card card-pad">
      <CardHeader
        title="Career direction"
        icon="bulb"
        hint={`From ${d.from}, ${d.on}. The market's view, for reference. Your own order is set on Target Roles.`}
        action={
          <a href={d.notion} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            Reflect in Notion <Icon name="external" size={14} />
          </a>
        }
      />
      <p className="mb-4 border-l-2 border-line pl-3 text-sm text-ink-2">{d.edge}</p>
      <div className="mb-4 rounded-lg border border-line p-3 text-sm">
        <p className="eyebrow mb-1">How to present yourself, {d.positioning.on}</p>
        <p className="mb-2 text-ink-2">{d.positioning.why}</p>
        <ul className="list-disc space-y-1 pl-5 text-ink-2">
          {d.positioning.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="eyebrow mb-2">Top 5 roles to target</p>
          <ol className="space-y-3 text-sm">
            {d.roles.map((r) => (
              <li key={r.title}>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-semibold">
                    {r.rank}. {r.title}
                  </span>
                  {r.mapsTo ? (
                    <Pill color="var(--c-green)">Your #{roles.indexOf(r.mapsTo) + 1 || "?"}: {r.mapsTo}</Pill>
                  ) : (
                    <Pill color="var(--c-grey)">Not a target role</Pill>
                  )}
                </div>
                <p className="text-xs text-ink-3">Also: {r.alsoCalled.join(", ")}</p>
                <p className="mt-1 text-ink-2">{r.why}</p>
                <p className="mt-1 text-ink-2">
                  <span className="font-medium text-ink">Do: </span>
                  {r.tip}
                </p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {r.sources.map((src, i) => (
                    <span key={src.url}>
                      {i > 0 && " · "}
                      <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-brand">
                        {src.label}
                      </a>
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <p className="eyebrow mb-2">Top 5 skills to showcase</p>
          <ol className="space-y-3 text-sm">
            {d.skills.map((k) => (
              <li key={k.name}>
                <span className="font-semibold">
                  {k.rank}. {k.name}
                </span>
                <p className="mt-1 text-ink-2">{k.how}</p>
                {k.tracks && (
                  <p className="mt-0.5 text-xs text-ink-3">
                    Growth tracks &ldquo;{k.tracks}&rdquo; in your matched jobs.{" "}
                    <Link href="/growth" className="text-brand">
                      Growth
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </ol>
          <p className="eyebrow mb-2 mt-5">Drop</p>
          {d.drop.map((x) => (
            <p key={x.what} className="text-sm text-ink-2">
              <span className="font-medium text-bad">{x.what}.</span> {x.why}{" "}
              <a href={x.source.url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand">
                {x.source.label}
              </a>
            </p>
          ))}
          <p className="mt-4 text-xs text-ink-3">{d.caveat}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Your target roles, in priority order, each with the similar job titles the Career
 * Agent has found across its job searches. Edit the roles in Settings.
 */
export default async function TargetRolesPage() {
  const ctx = await getContext();
  const { store, now } = ctx;
  const settings = ctx.settings;
  const roles = careerPrefs(settings).roles;
  const [matches, apps, proposals, market] = await Promise.all([
    store.jobMatches.since("2000-01-01").catch(() => []),
    store.applications.list().catch(() => []),
    store.roleProposals.recent(6).catch(() => []),
    store.market.latestReport().catch(() => null),
  ]);
  const groups = roleTitles(roles, matches, apps);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roles and resumes"
        sub={`The ${roles.length} roles the Applications bot hunts for, in your priority order, with similar titles found across ${matches.length} matched postings.`}
        action={
          <Link href="/career/roles" className="btn btn-ghost btn-sm">
            Edit roles
          </Link>
        }
      />

      <p className="card px-4 py-3 text-sm text-ink-2">
        Each role&apos;s resume is the PDF you uploaded on{" "}
        <Link href="/career/resumes" className="text-brand">
          Resumes
        </Link>
        ; a role with none uses your Master Resume.
      </p>

      <RoleOutlookCard
        proposal={proposals.find((p) => p.status === "new") ?? null}
        last={proposals.find((p) => p.status !== "new") ?? null}
        outlook={market?.report.outlook ?? []}
        evidence={market?.report.evidence ?? null}
        reportDate={market?.report.outlook ? market.forDate : null}
        current={roles.map((r) => r.name)}
      />

      <CareerDirection roles={roles.map((r) => r.name)} />

      <div className="grid gap-5 lg:grid-cols-2">
        {groups.map((g, i) => (
          <section key={g.role.name} className="card card-pad">
            <CardHeader
              title={`${i + 1}. ${g.role.name}`}
              icon="jobs"
              hint={`${g.matches} matched posting${g.matches === 1 ? "" : "s"} · ${g.applications} application${g.applications === 1 ? "" : "s"}`}
            />

            {marketNamesFor(g.role.name).length > 0 && (
              <p className="mb-3 text-xs text-ink-2">
                <span className="font-semibold text-ink">The market also calls it: </span>
                {marketNamesFor(g.role.name).join(", ")}.{" "}
                <a href="#direction" className="text-brand">
                  Career direction
                </a>
              </p>
            )}
            <p className="eyebrow mb-1.5">Resume</p>
            <p className="mb-3">
              <ResumeLink role={g.role.name} from="roles" />
            </p>

            <p className="eyebrow mb-1.5">Similar job titles found in your searches</p>
            {g.similar.length === 0 ? (
              <Empty>None yet. Titles appear here as the Applications bot finds matches for this role.</Empty>
            ) : (
              <ul className="space-y-1">
                {g.similar.map((t) => (
                  <li key={t.title} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{t.title}</span>
                    <span className="shrink-0 text-xs text-ink-3">
                      {t.count}× · {timeAgo(t.lastSeen, now)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <p className="eyebrow mb-1.5 mt-4">Titles Atlas searches for</p>
            <div className="flex flex-wrap gap-1.5">
              {g.searchedFor.map((t) => (
                <Pill key={t} color={COLORS[i % COLORS.length]!}>
                  {t}
                </Pill>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="text-sm text-ink-3">
        Your answer bank moved to{" "}
        <Link href="/career/setup#answers" className="text-brand hover:underline">
          Setup
        </Link>
        .
      </p>
    </div>
  );
}
