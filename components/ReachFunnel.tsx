import Link from "next/link";
import { CardHeader } from "@/components/ui";
import type { FunnelStepId, ReachFunnel as Funnel } from "@/lib/domain/reachFunnel";

// "Your reachable market" (lib/domain/reachFunnel.ts): one row per setting, with the jobs left,
// a bar for how much of the week that is, and what the step took out and why. Every number is
// also text, so the list reads without the bars. Server-rendered; nothing here decides anything.

/** Where the setting behind each step is changed. */
const WHERE: Record<FunnelStepId, { href: string; text: string } | null> = {
  all: null,
  stage: { href: "#your-targets", text: "Change your career stage" },
  roles: { href: "/career/roles", text: "Change your target roles" },
  rules: { href: "/career#fit-rules", text: "Change your fit rules" },
  pay: { href: "/settings", text: "Change your pay target" },
};

export function ReachFunnel({ f }: { f: Funnel }) {
  const total = f.steps[0]?.left ?? 0;
  const biggest = f.steps.find((s) => s.id === f.biggest);
  const emptied = f.steps.find((s) => s.id === f.emptiedAt);
  const fix = biggest ? WHERE[biggest.id] : null;
  return (
    <section id="reachable-market" className="card card-pad scroll-mt-20" aria-labelledby="reachable-market-title">
      <CardHeader title="Your reachable market" icon="jobs" hint="Postings seen in the last 7 days, narrowed by each of your settings in turn. Each row says how many are left and what that step took out." />
      <h2 id="reachable-market-title" className="sr-only">
        Your reachable market
      </h2>
      {total === 0 ? (
        <p className="text-sm text-ink-2">No postings were seen this week, so there is nothing to narrow yet.</p>
      ) : (
        <ol className="space-y-3">
          {f.steps.map((s) => {
            const share = Math.round((s.left / total) * 100);
            return (
              <li key={s.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="min-w-0 text-sm font-medium break-words text-ink">{s.label}</p>
                  <p className="text-sm tabular-nums text-ink">
                    {s.left.toLocaleString()} <span className="text-xs text-ink-3">left</span>
                  </p>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                  <div className="h-full rounded-full bg-[var(--c-career)]" style={{ width: `${share}%` }} />
                </div>
                {s.id !== "all" && (
                  <p className="mt-1 text-xs break-words text-ink-3">
                    {s.removed > 0 ? `Removed ${s.removed.toLocaleString()}${s.why ? `: ${s.why}` : ""}` : (s.why ?? "Removed none")}
                  </p>
                )}
                {/* The pay row adds up on its own: removed + reach it + state no pay = what reached it. */}
                {s.id === "pay" && f.hasTarget && (
                  <p className="mt-1 text-xs break-words text-ink-3">
                    {s.left.toLocaleString()} reach it · {f.noPayStated.toLocaleString()} state no pay, not counted against you
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {total > 0 && (emptied || biggest) && (
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-2">
          {emptied && <p>Nothing is left after the step &quot;{emptied.label}&quot;.</p>}
          {biggest && (
            <p>
              Your biggest filter: {biggest.label}
              {fix && (
                <>
                  {" · "}
                  {fix.href.startsWith("#") ? (
                    <a href={fix.href} className="inline-flex min-h-11 items-center underline">
                      {fix.text}
                    </a>
                  ) : (
                    <Link href={fix.href} className="inline-flex min-h-11 items-center underline">
                      {fix.text}
                    </Link>
                  )}
                </>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
