import { getContext } from "@/lib/context";
import { JOBS } from "@/lib/domain/registry";
import { PauseToggle } from "@/components/client/MissionControls";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "QA setup" };

// The QA section's Setup (owner's layout, 25 Nov 2026). The QA bot has one setting today: on or
// paused. What it does and when are listed so you can see what pausing it stops.
export default async function QaSetupPage() {
  const { store } = await getContext();
  const states = await store.agentState.list().catch(() => []);
  const paused = states.find((s) => s.agent === "qa")?.paused === true;
  const jobs = JOBS.filter((j) => j.bot === "qa");
  return (
    <div className="space-y-5">
      <PageHeader title="QA setup" sub="The QA bot reviews Atlas every week and scores the evals every day. It never uses the AI model, so it works when the model is what broke." />
      <section className="card card-pad">
        <CardHeader title="The QA bot" icon="shield" hint={paused ? "Paused: no weekly review and no daily eval scores until you resume it." : "On: it runs on its schedule."} action={<PauseToggle agent="qa" paused={paused} />} />
        <ul className="divide-y divide-line">
          {jobs.map((j) => (
            <li key={j.name} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
              <span className="font-medium">{j.name}</span>
              <span className="text-ink-3">{j.when}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
