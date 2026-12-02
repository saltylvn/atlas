import { getContext } from "@/lib/context";
import { CHECKED, STACK } from "@/lib/domain/buildKit";
import { shortDate } from "@/lib/domain/dates";
import { Icon } from "@/components/Icon";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Stack" };

/** Your default stack (global CLAUDE.md): what each piece is for, when not to use it, and the alternative. */
export default async function StackPage() {
  await getContext();
  return (
    <div className="space-y-5">
      <PageHeader title="Stack" sub="Your default stack, with why each piece earns its place, when to reach for something else, and the official docs. $0: free tiers only." />
      <section className="card card-pad" aria-labelledby="stack-title">
        <CardHeader title="Default stack" icon="layers" hint="Start here unless a project says otherwise. Before adopting anything new: check its docs and version, audit it, pin it, and ask before adding a dependency." />
        <h2 id="stack-title" className="sr-only">
          Default stack
        </h2>
        <ul className="divide-y divide-line">
          {STACK.map((s) => (
            <li key={s.layer} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="eyebrow">{s.layer}</span>
                <span className="min-w-0 flex-1 text-sm font-medium break-words">{s.pick}</span>
                <a href={s.docs} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-brand hover:underline md:min-h-0">
                  Docs <Icon name="external" size={12} />
                </a>
              </div>
              <p className="mt-1 text-sm text-ink-2">{s.why}</p>
              <p className="mt-1 text-xs text-ink-2">
                <span className="font-medium text-ink">Not when: </span>
                {s.whenNot}
              </p>
              <p className="mt-0.5 text-xs text-ink-3">
                <span className="font-medium text-ink-2">Instead: </span>
                {s.alternative}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-ink-3">Checked against official docs on {shortDate(CHECKED)}.</p>
    </div>
  );
}
