import { dailyAiLimit } from "@/lib/ai/budget";
import { getContext } from "@/lib/context";
import { Switch, UsageBudgetForm } from "@/components/client/SettingsForm";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Usage setup" };

// The Usage section's Setup (owner's layout, 25 Nov 2026): the monthly budget Usage measures
// against, the daily call limit, and the switch that turns AI off.
export default async function UsageSetupPage() {
  const { settings } = await getContext();
  return (
    <div className="space-y-5">
      <PageHeader title="Usage setup" sub="Your monthly AI budget, the daily call limit, and the switch that stops all AI calls." />
      <section className="card card-pad">
        <CardHeader title="Monthly budget" icon="gauge" />
        <UsageBudgetForm s={settings} />
      </section>
      <section className="card card-pad">
        <CardHeader title="Limits" icon="shield" />
        <div className="divide-y divide-line">
          <Switch name="aiEnabled" on={settings.aiEnabled} label="AI calls" hint="Off = no model calls at all: the briefs, agents and reports run on their rules." />
          <div className="py-3">
            <p className="text-sm font-semibold">Daily call limit: {dailyAiLimit()}</p>
            <p className="text-xs text-ink-3">Set by ATLAS_AI_DAILY_LIMIT in Vercel, so a mistake here cannot raise it. Calls past it are refused until midnight UTC.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
