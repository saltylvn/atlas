import { CoachButton, StageToggle } from "@/components/client/ResumeCoach";
import { CoachSchema, coachSkills, STAGE_LABEL, stageOf } from "@/lib/domain/resumeCoach";
import Link from "next/link";
import { careerPrefs } from "@/lib/agents/career";
import { loadMySkills } from "@/lib/agents/mySkills";
import { getContext } from "@/lib/context";
import { recentTech } from "@/lib/marketData";
import { inRoleOrder, RESUME_MAX_BYTES } from "@/lib/domain/resumeUpload";
import {
  ReadResumesButton,
  ResumeBoxes,
} from "@/components/client/ResumeUpload";
import { resumeAdvice } from "@/lib/domain/resumeAdvice";
import { addDays } from "@/lib/domain/dates";
import {
  lengthNote,
  resumeScorecards,
  SCORE_DAYS,
  SCORE_PARTS,
  SCORE_SOURCES,
  type ResumeScorecard,
} from "@/lib/domain/resumeScore";
import { CardHeader, Empty, PageHeader, Pill } from "@/components/ui";

export const metadata = { title: "Resumes" };

const pct = (x: number) => `${Math.round(x * 100)}%`;
const tone = (score: number) =>
  score >= 75
    ? "var(--c-green)"
    : score >= 55
      ? "var(--c-warn)"
      : "var(--c-red)";

/** One resume against what its role's postings ask for. */
function Scorecard({ c }: { c: ResumeScorecard }) {
  const missing = c.keywords.filter((k) => !k.onResume);
  const easy = missing.filter((k) => k.haveElsewhere);
  const gaps = missing.filter((k) => !k.haveElsewhere);
  return (
    <section
      className="card card-pad space-y-4"
      aria-labelledby={`resume-${c.name}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2
            id={`resume-${c.name}`}
            className="h-display text-lg font-medium break-words"
          >
            {c.name}
          </h2>
          <p className="text-xs text-ink-3">
            Measured against {c.postings.toLocaleString()} {c.against} postings
            from the last {SCORE_DAYS} days
          </p>
        </div>
        <Pill color={tone(c.score)}>{c.score} / 100</Pill>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <h3 className="eyebrow mb-2">
            Keywords postings ask for · {pct(c.coverage)} covered
          </h3>
          {c.keywords.length === 0 ? (
            <p className="text-sm text-ink-3">
              No postings for this role name skills yet.
            </p>
          ) : (
            <ul
              className="flex flex-wrap gap-1.5"
              aria-label="Skills postings ask for, most asked first"
            >
              {c.keywords.map((k) => (
                <li
                  key={k.skill}
                  className="chip"
                  title={`${k.skill}: in ${pct(k.share)} of postings; ${k.onResume ? "on this resume" : k.haveElsewhere ? "missing here, but you have it" : "missing"}`}
                >
                  <span aria-hidden="true">
                    {k.onResume ? "✓" : k.haveElsewhere ? "+" : "·"}
                  </span>{" "}
                  {k.skill} <span className="text-ink-3">{pct(k.share)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-ink-3">
            ✓ on this resume · + you have it elsewhere: an easy add · · a gap to
            learn or build
          </p>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
          <dt className="text-ink-2">Easy adds</dt>
          <dd className="break-words">
            {easy.length
              ? easy.map((k) => k.skill).join(", ")
              : "None: every skill you have is on it"}
          </dd>
          <dt className="text-ink-2">Gaps</dt>
          <dd className="break-words">
            {gaps.length
              ? gaps
                  .slice(0, 6)
                  .map((k) => k.skill)
                  .join(", ")
              : "None in the top 20"}
          </dd>
          <dt className="text-ink-2">Headline</dt>
          <dd>
            {c.headline.ok
              ? `Names the role (${c.headline.wanted})`
              : `Add "${c.headline.wanted}" near the top`}
          </dd>
          <dt className="text-ink-2">Numbers</dt>
          <dd>
            {c.bullets.quantified} of {c.bullets.lines} bullets carry a number
            {c.bullets.lines && c.bullets.quantified / c.bullets.lines < 0.6
              ? ": aim for 6 in 10"
              : ""}
          </dd>
          <dt className="text-ink-2">Length</dt>
          <dd>{lengthNote(c.words)}</dd>
        </dl>
      </div>

      {c.bullets.weak.length > 0 && (
        <div>
          <h3 className="eyebrow mb-1">Weak openings to rewrite</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
            {c.bullets.weak.map((l) => (
              <li key={l} className="break-words">
                {l}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * Resumes (owner's layout, 25 Nov 2026): where all your resumes live. Upload on top, one box per
 * role on Target Roles, in your order; below, each resume scored against its role's postings.
 */
export default async function ResumesPage() {
  const ctx = await getContext();
  const { store, today, settings } = ctx;
  const roles = careerPrefs(settings).roles.map((r) => r.name);
  const [postings, uploaded, texts, mine] = await Promise.all([
    recentTech(ctx, addDays(today, -SCORE_DAYS)).catch(() => []),
    store.resumes.list().catch(() => []),
    store.resumes.texts().catch(() => []),
    loadMySkills(ctx),
  ]);
  const cards = resumeScorecards(
    texts.map((t) => ({ name: t.label, text: t.text })),
    {
      postings,
      today,
      mySkills: mine.have,
      roleOrder: roles,
    },
  );
  // The Resume Coach: saved coaching per resume, the skills to list, and the stage you target.
  const stage = stageOf(settings);
  const saved = await store.resumes.coaching().catch(() => ({}) as Record<string, unknown>);
  // In your Target Roles order, the Master Resume last.
  const coached = inRoleOrder(uploaded, roles).map((u) => {
    const parsed = CoachSchema.safeParse((saved as Record<string, unknown>)[u.label]);
    const card = cards.find((c) => c.name === u.label);
    return { label: u.label, coach: parsed.success ? parsed.data : null, skills: card ? coachSkills(card) : null };
  });
  const advice = resumeAdvice(
    cards,
    roles,
    uploaded.map((u) => u.label),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Resumes"
        sub="All your resumes live here: one for each of your target roles, and how each measures up against what that role's job postings ask for."
      />
      <section id="upload" className="card card-pad scroll-mt-20">
        <CardHeader
          title="Your resumes"
          icon="copy"
          action={<ReadResumesButton disabled={uploaded.length === 0} />}
          hint={`One PDF for each role on Target Roles, in your order (up to ${RESUME_MAX_BYTES / 1_000_000} MB). Atlas reads the text; Autofill, the Career Mentor and Ask Atlas use it. A new upload replaces that role's resume.`}
        />
        <ResumeBoxes
          roles={roles}
          resumes={uploaded}
          maxMb={RESUME_MAX_BYTES / 1_000_000}
        />
        <p className="mt-3 text-xs text-ink-3">
          The boxes follow <Link href="/career/roles">Target Roles</Link>:
          rename or reorder a role there and its box follows.
        </p>
      </section>
      <section id="coach" className="card card-pad scroll-mt-20" aria-labelledby="coach-title">
        <CardHeader
          title="Resume coach"
          icon="sparkle"
          action={<CoachButton disabled={uploaded.length === 0} />}
          hint={`For each resume: headlines to use, the 10 skills to list and edits to make, for ${STAGE_LABEL[stage]} roles, in step with the Career Map. Skills are picked by rules from the postings; headlines and edits are written by AI and every edit is checked against your resume. Nothing is changed for you.`}
        />
        <h2 id="coach-title" className="sr-only">
          Resume coach
        </h2>
        <div className="mb-4">
          <p className="mb-1 text-xs font-medium text-ink-2">The stage you are targeting</p>
          <StageToggle stage={stage} />
        </div>
        {coached.length === 0 ? (
          <Empty>Upload a resume above, then press Coach me.</Empty>
        ) : (
          <div className="space-y-4">
            {coached.map((c) => (
              <article key={c.label} id={`coach-${c.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="scroll-mt-20 rounded-xl border border-line p-3 md:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="h-display min-w-0 flex-1 font-medium break-words">{c.label}</h3>
                  {c.coach && <Pill color={c.coach.writer === "model" ? "var(--c-ai)" : "var(--c-grey)"}>{c.coach.writer === "model" ? "AI, checked" : "Rules"}</Pill>}
                </div>
                {c.coach?.path && (
                  <p className="mt-1 text-xs text-ink-2 break-words">
                    Career Map: <Link href="/career/map" className="font-medium text-brand hover:underline">{c.coach.path.name}</Link>. {c.coach.path.next}
                  </p>
                )}
                <h4 className="eyebrow mt-3 mb-1">Headlines</h4>
                {c.coach ? (
                  <ul className="space-y-1">
                    {c.coach.headlines.map((h) => (
                      <li key={h} className="rounded-lg bg-surface-2 px-3 py-2 text-sm break-words">
                        {h}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-3">Press Coach me for headlines and edits.</p>
                )}
                {c.skills && (
                  <>
                    <h4 className="eyebrow mt-3 mb-1">Top {c.skills.top.length} skills to list</h4>
                    {c.skills.top.length ? (
                      <ol className="flex flex-wrap gap-1.5">
                        {c.skills.top.map((k, n) => (
                          <li key={k.skill} className="chip" title={`In ${Math.round(k.share * 100)}% of the role's postings; ${k.onResume ? "on this resume" : "you have it: add it"}`}>
                            <span className="font-mono text-ink-3">{n + 1}</span> {k.skill} <span className="text-ink-3">{Math.round(k.share * 100)}%</span>
                            {!k.onResume && <span className="text-brand"> + add</span>}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-sm text-ink-3">None of the role&apos;s most asked skills are marked as yours yet: tick them on Growth.</p>
                    )}
                    {c.skills.build.length > 0 && (
                      <p className="mt-2 text-xs text-ink-2 break-words">
                        🏗️ Build first, before you list them: {c.skills.build.map((k) => `${k.skill} (${Math.round(k.share * 100)}%)`).join(", ")}
                      </p>
                    )}
                  </>
                )}
                {c.coach && c.coach.notes.length > 0 && (
                  <>
                    <h4 className="eyebrow mt-3 mb-1">Edits</h4>
                    <ol className="space-y-2">
                      {c.coach.notes.map((n) => (
                        <li key={n.quote} className="rounded-lg border border-line p-3 text-sm">
                          <p className="text-xs text-ink-3 break-words">&ldquo;{n.quote}&rdquo;</p>
                          <p className="mt-1 break-words">{n.edit}</p>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="card card-pad" aria-labelledby="advice">
        <CardHeader
          title="What to change first"
          icon="sparkle"
          hint="The changes worth the most points across your resumes, from what each role's postings ask for. Make them in your resume editor, upload the new PDF, then press Read my resumes."
        />
        <h2 id="advice" className="sr-only">
          What to change first
        </h2>
        {advice.length === 0 ? (
          <Empty>
            {cards.length
              ? "Nothing urgent: every resume names its role, carries numbers and covers the skills you have."
              : "Upload a resume above to see what to change first."}
          </Empty>
        ) : (
          <ol className="space-y-2">
            {advice.map((a, i) => (
              <li
                key={`${a.kind}-${a.resume}`}
                className="flex gap-3 rounded-lg border border-line p-3"
              >
                <span className="font-mono text-xs text-ink-3" aria-hidden>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium break-words">
                    {a.action}
                  </span>
                  <span className="block text-xs text-ink-2 break-words">
                    {a.why}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <ScoreMethod />
      {cards.length === 0 ? (
        <Empty>
          No scores yet. Upload a resume above and its score shows here.
        </Empty>
      ) : (
        cards.map((c) => <Scorecard key={c.name} c={c} />)
      )}
    </div>
  );
}

/** How the score works: each part, exactly what is measured, and the sources behind it. */
function ScoreMethod() {
  const byId = new Map(SCORE_SOURCES.map((s) => [s.id, s]));
  const num = new Map(SCORE_SOURCES.map((s, i) => [s.id, i + 1]));
  return (
    <section className="card card-pad" aria-labelledby="score-method">
      <CardHeader title="How the score works" icon="sparkle" hint="A rules score out of 100, the same every time for the same resume and postings. No AI is used. The weights are Atlas's own choice, built on the guidance cited below; they are not a published standard." />
      <h2 id="score-method" className="sr-only">
        How the score works
      </h2>
      <ol className="space-y-2">
        {SCORE_PARTS.map((p) => (
          <li key={p.key} className="rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="min-w-0 flex-1 text-sm font-medium break-words">{p.label}</span>
              <span className="font-mono text-xs text-ink-2">{p.points} pts</span>
            </div>
            <p className="mt-1 text-xs text-ink-2 break-words">{p.how}</p>
            <p className="mt-1 text-xs text-ink-3 break-words">
              Why: {p.why}{" "}
              <span aria-label="Sources">
                {p.sources.map((id) => (
                  <a key={id} href={`#score-source-${id}`} className="font-mono text-brand hover:underline" title={byId.get(id)?.name}>
                    [{num.get(id)}]
                  </a>
                ))}
              </span>
            </p>
          </li>
        ))}
      </ol>
      <h3 className="eyebrow mt-4 mb-1">Sources</h3>
      <ol className="space-y-1.5 text-xs">
        {SCORE_SOURCES.map((s, i) => (
          <li key={s.id} id={`score-source-${s.id}`} className="scroll-mt-20 break-words">
            <span className="font-mono text-ink-3">[{i + 1}]</span>{" "}
            {s.url ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
                {s.name}
              </a>
            ) : (
              <span className="font-medium">{s.name}</span>
            )}{" "}
            <Pill color="var(--c-grey)">{s.kind === "data" ? "Data Atlas reads" : "Guidance cited"}</Pill> <span className="text-ink-2">{s.what}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-ink-3">Guidance links checked 29 Nov 2026. They are cited, never fetched by Atlas.</p>
    </section>
  );
}
