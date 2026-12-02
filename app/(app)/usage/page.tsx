import Link from "next/link";
import { dailyAiLimit } from "@/lib/ai/budget";
import { aiConfigured, aiName } from "@/lib/ai/model";
import { getContext } from "@/lib/context";
import { AGENTS } from "@/lib/domain/agents";
import { addDays, shortDate, zonedToUtc } from "@/lib/domain/dates";
import { usageSummary, type UsageRow } from "@/lib/domain/usage";
import { Icon } from "@/components/Icon";
import { StatTile } from "@/components/MarketCharts";
import { CardHeader, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "AI usage" };

// Usage (owner's request, 25 Nov 2026): how many AI calls Atlas makes against its daily limit, and
// what they would cost on a paid plan, by agent and by model. Read from the records Atlas already
// keeps (lib/domain/usage.ts). It shows; it stops nothing.

const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? "under 1¢" : `$${n.toFixed(2)}`);
const num = (n: number) => n.toLocaleString();
const nameOf = (id: string) => AGENTS.find((a) => a.id === id)?.name ?? id;

function Rows({ rows, label }: { rows: UsageRow[]; label: (name: string) => string }) {
  if (rows.length === 0) return <Empty>No model calls in the last 30 days.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="text-xs text-ink-3">
          <tr>
            <th className="py-1.5 font-medium">Name</th>
            <th className="py-1.5 text-right font-medium">Runs</th>
            <th className="py-1.5 text-right font-medium">Tokens in</th>
            <th className="py-1.5 text-right font-medium">Tokens out</th>
            <th className="py-1.5 text-right font-medium">Est. cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-1.5">{label(r.name)}</td>
              <td className="py-1.5 text-right tabular-nums">{num(r.runs)}</td>
              <td className="py-1.5 text-right tabular-nums">{num(r.inputTokens)}</td>
              <td className="py-1.5 text-right tabular-nums">{num(r.outputTokens)}</td>
              <td className="py-1.5 text-right tabular-nums">{usd(r.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function UsagePage() {
  const { store, settings, today } = await getContext();
  const since = zonedToUtc(addDays(today, -30), "00:00", settings.timezone).toISOString();
  const [runs, calls, callsToday] = await Promise.all([store.agentRuns.since(since).catch(() => []), store.aiUsage.since(since).catch(() => []), store.aiUsage.countToday().catch(() => 0)]);
  const s = usageSummary({ today, timeZone: settings.timezone, runs, calls, callsToday, dailyLimit: dailyAiLimit(), monthlyBudgetUsd: settings.usageBudgetUsd ?? 0 });
  const peak = Math.max(1, ...s.perDay.map((d) => d.calls));
  const budgetNote =
    s.budget.status === "free"
      ? "No budget set: the free tier. Set one on Setup."
      : `${Math.round((s.budget.share ?? 0) * 100)}% of your ${usd(s.budget.monthlyUsd)} monthly budget${s.budget.status === "over" ? ": over it" : s.budget.status === "near" ? ": near it" : ""}.`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI usage"
        sub={`What Atlas's AI calls cost and how close they run to the daily limit. ${aiConfigured() ? `Model: ${aiName()}.` : "No AI key is set: Atlas runs on its rules."}`}
        action={
          <Link href="/usage/setup" className="btn btn-ghost btn-sm min-h-11">
            <Icon name="settings" size={14} /> Setup
          </Link>
        }
      />

      <section aria-label="Headline figures" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="AI calls today" value={`${num(s.today.calls)} of ${num(s.today.limit)}`} note={`The daily limit. ${Math.round(s.today.share * 100)}% used; it resets at midnight UTC.`} />
        <StatTile label="AI calls, 7 days" value={num(s.week.calls)} note={`${num(s.week.byModel)} of ${num(s.week.runs)} finished runs used a model.`} />
        <StatTile label="Est. cost, 30 days" value={usd(s.month.costUsd)} note={`${num(s.month.inputTokens + s.month.outputTokens)} tokens. At paid-tier prices; on the free tier the bill is $0.`} />
        <StatTile label="This month" value={usd(s.budget.spentUsd)} note={budgetNote} />
      </section>

      <section className="card card-pad">
        <CardHeader title="AI calls a day" icon="chart" hint="The last 14 days. Each call counts against the daily limit." />
        <ol className="flex h-36 items-end gap-1.5" aria-label="AI calls a day, the last 14 days">
          {s.perDay.map((d) => (
            <li key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[0.65rem] tabular-nums text-ink-3">{d.calls || ""}</span>
              <span className="w-full rounded-t bg-[var(--c-usage)]" style={{ height: `${Math.max(2, (d.calls / peak) * 100)}%`, opacity: d.calls ? 1 : 0.25 }} title={`${shortDate(d.day)}: ${d.calls} calls`} />
              <span className="sr-only">
                {shortDate(d.day)}: {d.calls} calls
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-1 flex justify-between text-xs text-ink-3">
          <span>{shortDate(s.perDay[0]!.day)}</span>
          <span>{shortDate(s.perDay.at(-1)!.day)}</span>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card card-pad">
          <CardHeader title="By agent, 30 days" icon="team" hint="Runs that used a model. Costs are estimates at paid-tier prices." />
          <Rows rows={s.agents} label={nameOf} />
        </section>
        <section className="card card-pad">
          <CardHeader title="By model, 30 days" icon="sparkle" hint="Which model answered. A run that fell back to rules has no model." />
          <Rows rows={s.models} label={(m) => m} />
        </section>
      </div>

      <p className="text-xs text-ink-3">Not counted here: Vercel, Supabase and Firecrawl usage, which each service shows in its own dashboard.</p>
    </div>
  );
}
