import { getContext } from "@/lib/context";
import { DailySettingsForm } from "@/components/client/SettingsForm";
import { CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Daily Desk setup" };

// The Daily Desk's Setup (owner's layout, 25 Nov 2026): what the briefs, the plan, the news and the
// Email bot work from. The rest of Atlas's settings sit in each desk's own Setup.
export default async function DailySetupPage() {
  const { settings } = await getContext();
  return (
    <div className="space-y-5">
      <PageHeader title="Daily Desk setup" sub="You, your place and day, the news you get, and the mail the Email bot keeps or tracks." />
      <section className="card card-pad">
        <CardHeader title="Your day" icon="settings" />
        <DailySettingsForm s={settings} />
      </section>
    </div>
  );
}
