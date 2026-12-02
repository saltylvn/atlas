import Link from "next/link";
import { StageSelect } from "@/components/client/StageSelect";
import { thousands } from "@/lib/domain/searchProfile";
import type { Targets } from "@/lib/domain/targets";

/**
 * What every job list on this page is filtered by, in one line, with the stage you can change
 * here and links to the rest (target roles, fit rules). The text is server-rendered; only the
 * stage select is a client component.
 */
export function YourTargets({ t }: { t: Targets }) {
  const parts = [
    t.stageLabel,
    t.years === null ? "no years limit" : `up to ${t.years} year${t.years === 1 ? "" : "s"}`,
    t.target > 0 ? `${thousands(t.target)} target` : "no pay target",
    `${t.roles.length} role${t.roles.length === 1 ? "" : "s"}`,
    ...(t.rules.never.length ? [`Never: ${t.rules.never.join(", ")}`] : []),
    ...(t.rules.must.length ? [`Must have: ${t.rules.must.join(", ")}`] : []),
  ];
  return (
    <section id="your-targets" className="card card-pad flex scroll-mt-20 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Your targets">
      <div className="min-w-0 space-y-1">
        <p className="eyebrow">Your targets</p>
        <p className="text-sm break-words text-ink-2">{parts.join(" · ")}</p>
        <p className="text-xs text-ink-3">
          <Link href="/career/roles" className="inline-flex min-h-11 items-center underline">
            Target roles
          </Link>
          {" · "}
          <a href="/career#fit-rules" className="inline-flex min-h-11 items-center underline">
            Fit rules
          </a>
        </p>
      </div>
      <StageSelect stage={t.stage} />
    </section>
  );
}
