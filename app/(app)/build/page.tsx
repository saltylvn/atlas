import Link from "next/link";
import { getContext } from "@/lib/context";
import { CHECKED, DESIGN_WORKSHEET, PATTERNS, STAGES } from "@/lib/domain/buildKit";
import { shortDate } from "@/lib/domain/dates";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Build" };

const JUMPS = [
  ["#cycle", "Build cycle"],
  ["#design", "System design"],
  ["#patterns", "Patterns"],
] as const;

/**
 * Build (owner's design, 29 Nov 2026): your right hand from planning to shipping. The build cycle
 * with a checklist per stage, the system-design worksheet and the patterns worth naming. Content
 * lives in lib/domain/buildKit.ts, checked against official docs on CHECKED.
 */
export default async function BuildPage() {
  await getContext();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Build"
        sub={
          <>
            Plan, design, build, test, ship, review. Your checklists, the design worksheet and the patterns, with your{" "}
            <Link href="/build/stack" className="text-brand hover:underline">
              stack
            </Link>
            ,{" "}
            <Link href="/build/cli" className="text-brand hover:underline">
              command line
            </Link>{" "}
            and{" "}
            <Link href="/build/python" className="text-brand hover:underline">
              Python
            </Link>{" "}
            references a tap away.
          </>
        }
      />
      <nav aria-label="On this page" className="flex flex-wrap gap-1.5">
        {JUMPS.map(([href, label]) => (
          <a key={href} href={href} className="chip min-h-11 md:min-h-0">
            {label}
          </a>
        ))}
      </nav>

      <section id="cycle" className="card card-pad scroll-mt-20" aria-labelledby="cycle-title">
        <CardHeader title="The build cycle" icon="flow" hint="Each stage is done when its checklist is. Taken from your own rules: lean, tested, least privilege, nothing outward-facing without your approval." />
        <h2 id="cycle-title" className="sr-only">
          The build cycle
        </h2>
        <ol className="mb-4 flex flex-wrap items-center gap-1 text-xs" aria-label="Stages">
          {STAGES.map((s, i) => (
            <li key={s.id} className="flex items-center gap-1">
              <a href={`#stage-${s.id}`} className="chip min-h-11 md:min-h-0">
                <span className="font-mono text-ink-3">{i + 1}</span> {s.label}
              </a>
              {i < STAGES.length - 1 && (
                <span aria-hidden className="text-ink-3">
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
        <div className="grid gap-3 lg:grid-cols-2">
          {STAGES.map((s, i) => (
            <article key={s.id} id={`stage-${s.id}`} className="scroll-mt-20 rounded-xl border border-line p-3 md:p-4">
              <h3 className="h-display font-medium">
                <span className="font-mono text-sm text-ink-3">{i + 1}</span> {s.label}
              </h3>
              <p className="mt-0.5 text-sm text-ink-2">{s.goal}</p>
              <p className="eyebrow mt-3 mb-1">Done when</p>
              <ul className="space-y-1 text-sm">
                {s.checklist.map((c) => (
                  <li key={c} className="flex gap-2">
                    <span aria-hidden className="text-ink-3">
                      ☐
                    </span>
                    <span className="min-w-0 break-words">{c}</span>
                  </li>
                ))}
              </ul>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-medium text-ink-2">Consider</summary>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2">
                  {s.consider.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </details>
              <p className="mt-2 text-xs text-ink-3">
                <span className="font-medium text-ink-2">Habit:</span> {s.habit}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section id="design" className="card card-pad scroll-mt-20" aria-labelledby="design-title">
        <CardHeader title="System design worksheet" icon="bulb" hint="Answer these before the code. For each big choice, write the recommended option, one or two alternatives and the trade-off in a line." />
        <h2 id="design-title" className="sr-only">
          System design worksheet
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {DESIGN_WORKSHEET.map((d) => (
            <div key={d.title} className="rounded-lg border border-line p-3">
              <h3 className="text-sm font-medium">{d.title}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-2">
                {d.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section id="patterns" className="card card-pad scroll-mt-20" aria-labelledby="patterns-title">
        <CardHeader title="Patterns worth naming" icon="layers" hint="Name the pattern in your plan and your pull request, so the next reader knows the shape. Each has a real example in Atlas." />
        <h2 id="patterns-title" className="sr-only">
          Patterns worth naming
        </h2>
        <dl className="grid gap-3 md:grid-cols-2">
          {PATTERNS.map((p) => (
            <div key={p.name} className="rounded-lg border border-line p-3">
              <dt className="text-sm font-medium">{p.name}</dt>
              <dd className="mt-1 text-sm text-ink-2">{p.what}</dd>
              <dd className="mt-1 text-xs text-ink-2">
                <span className="font-medium text-ink">When: </span>
                {p.when}
              </dd>
              <dd className="mt-1 text-xs text-ink-3 break-words">
                <span className="font-medium text-ink-2">In Atlas: </span>
                {p.example}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="text-xs text-ink-3">Checked against official docs on {shortDate(CHECKED)}.</p>
    </div>
  );
}
