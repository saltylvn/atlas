import { getContext } from "@/lib/context";
import { CHECKED, PYTHON } from "@/lib/domain/buildKit";
import { shortDate } from "@/lib/domain/dates";
import { CopyButton } from "@/components/client/CareerActions";
import { Icon } from "@/components/Icon";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Python" };

/** Python fundamentals for early-career work: one idea per card, a runnable example, the first mistake to avoid. */
export default async function PythonPage() {
  await getContext();
  return (
    <div className="space-y-5">
      <PageHeader title="Python" sub="The fundamentals, one idea per card: what it is, an example you can run, and the mistake people make first. Python 3.12 and later." />
      <nav aria-label="Lessons" className="flex flex-wrap gap-1.5">
        {PYTHON.map((l, i) => (
          <a key={l.id} href={`#${l.id}`} className="chip min-h-11 md:min-h-0">
            <span className="font-mono text-ink-3">{i + 1}</span> {l.title}
          </a>
        ))}
      </nav>
      <div className="grid gap-4 lg:grid-cols-2">
        {PYTHON.map((l, i) => (
          <section key={l.id} id={l.id} className="card card-pad scroll-mt-20" aria-labelledby={`${l.id}-title`}>
            <CardHeader
              title={`${i + 1}. ${l.title}`}
              icon="code"
              action={
                <a href={l.docs} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-brand hover:underline md:min-h-0">
                  Docs <Icon name="external" size={12} />
                </a>
              }
            />
            <h2 id={`${l.id}-title`} className="sr-only">
              {l.title}
            </h2>
            <p className="text-sm text-ink-2">{l.idea}</p>
            <div className="relative mt-3">
              <pre className="overflow-x-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed">
                <code>{l.code}</code>
              </pre>
              <div className="mt-1 flex justify-end">
                <CopyButton text={l.code} />
              </div>
            </div>
            <p className="mt-2 text-xs text-ink-2">
              <span className="font-medium text-ink">Watch out: </span>
              {l.watch}
            </p>
          </section>
        ))}
      </div>
      <p className="text-xs text-ink-3">Checked against the official Python docs on {shortDate(CHECKED)}.</p>
    </div>
  );
}
