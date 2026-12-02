import Link from "next/link";
import { mentorInput } from "@/lib/agents/dataMentor";
import { getContext } from "@/lib/context";
import { shortDate } from "@/lib/domain/dates";
import { JOB_SOURCES } from "@/lib/domain/jobSources";
import { DetailModeSelect, FloorsForm, SourceSwitch } from "@/components/client/DataPipelineControls";
import { Icon } from "@/components/Icon";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Data setup" };

const pct = (x: number) => `${Math.round(x * 100)}%`;

// The Data section's Setup (owner's layout, 25 Nov 2026): which sources the Scout reads, how much
// detail it fetches, and the quality floors. Moved here from the bottom of the Data Pipeline page,
// which keeps the step-by-step setup and the pipeline itself.
export default async function DataSetupPage() {
  const ctx = await getContext();
  const input = await mentorInput(ctx);
  const { config, quality } = input;
  const bySource = new Map((quality?.sources ?? []).map((s) => [s.source, s]));
  return (
    <div className="space-y-5">
      <PageHeader
        title="Data setup"
        sub="Which sources the Scout reads, how much detail it fetches, and when a figure counts as weak."
        action={
          <Link href="/data" className="btn btn-ghost btn-sm min-h-11">
            Data Pipeline <Icon name="arrow" size={14} />
          </Link>
        }
      />
      <section className="card card-pad" aria-labelledby="sources">
        <CardHeader title="Sources" icon="plug" hint={`Turn a source off and the Scout stops reading it at the next sync. ${quality ? `Counts are from the last run, ${shortDate(quality.day)}.` : "Counts appear after the first run."}`} />
        <ul className="divide-y divide-line">
          {JOB_SOURCES.map((src) => {
            const q = bySource.get(src.name);
            return (
              <li key={src.name} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-sm font-medium">{src.name}</p>
                  <p className="text-xs text-ink-3">{src.what}</p>
                  {q && (
                    <p className="text-xs text-ink-2">
                      Last run: {q.read.toLocaleString()} read, {q.tech.toLocaleString()} tech, {q.tech ? pct(q.withPay / q.tech) : "0%"} with pay
                    </p>
                  )}
                </div>
                <SourceSwitch name={src.name} on={!config.sourcesOff.includes(src.name)} />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card card-pad" aria-labelledby="controls">
        <CardHeader title="Quality floors, company cap and details" icon="settings" hint="The floors decide when Mission Control flags a figure as weak. The cap limits how much one company counts in shares and medians on the Market page." />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <FloorsForm floors={config.floors} cap={config.companyCap} />
          <DetailModeSelect mode={config.details} />
        </div>
        <p className="mt-3 text-xs text-ink-3">
          Keys: BLS {input.keys.bls ? "set" : "not set"} · FRED {input.keys.fred ? "set" : "not set"} · Adzuna {input.keys.adzuna ? "set" : "not set"}. Keys live in Vercel only.
        </p>
      </section>
    </div>
  );
}
