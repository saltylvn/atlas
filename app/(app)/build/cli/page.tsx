import { getContext } from "@/lib/context";
import { CHECKED, CLI } from "@/lib/domain/buildKit";
import { shortDate } from "@/lib/domain/dates";
import { CopyButton } from "@/components/client/CareerActions";
import { Icon } from "@/components/Icon";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Command line" };

/** The commands you use while building, tool by tool, with a warning on the ones that are hard to undo. */
export default async function CliPage() {
  await getContext();
  return (
    <div className="space-y-5">
      <PageHeader title="Command line" sub="The commands you reach for while building, tool by tool. A red note marks the ones that are hard to undo." />
      <nav aria-label="Tools" className="flex flex-wrap gap-1.5">
        {CLI.map((g) => (
          <a key={g.id} href={`#${g.id}`} className="chip min-h-11 md:min-h-0">
            {g.tool}
          </a>
        ))}
      </nav>
      {CLI.map((g) => (
        <section key={g.id} id={g.id} className="card card-pad scroll-mt-20" aria-labelledby={`${g.id}-title`}>
          <CardHeader
            title={g.tool}
            icon="terminal"
            hint={g.what}
            action={
              <a href={g.docs} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-brand hover:underline md:min-h-0">
                Docs <Icon name="external" size={12} />
              </a>
            }
          />
          <h2 id={`${g.id}-title`} className="sr-only">
            {g.tool}
          </h2>
          <ul className="space-y-2">
            {g.commands.map((c) => (
              <li key={c.cmd} className="rounded-lg border border-line p-3">
                <div className="flex items-start gap-2">
                  <code className="min-w-0 flex-1 font-mono text-sm break-all">{c.cmd}</code>
                  <CopyButton text={c.cmd} />
                </div>
                <p className="mt-1 text-xs text-ink-2">{c.does}</p>
                {c.careful && <p className="mt-1 text-xs text-bad">{c.careful}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-ink-3">Checked against official docs on {shortDate(CHECKED)}.</p>
    </div>
  );
}
