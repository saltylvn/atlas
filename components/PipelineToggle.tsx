import Link from "next/link";
import { Icon } from "@/components/Icon";

/** Switches the Pipeline + Tracker tab between its two views. Links, so each keeps its own address. */
export function PipelineToggle({ view }: { view: "pipeline" | "tracker" }) {
  const tab = (on: boolean) => `flex min-h-11 items-center gap-1.5 rounded-md px-3.5 text-sm font-medium ${on ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line-strong)]" : "text-ink-2 hover:text-ink"}`;
  return (
    <nav aria-label="Pipeline or Tracker" className="inline-flex gap-1 rounded-lg bg-surface-2 p-1">
      <Link href="/applications" aria-current={view === "pipeline" ? "page" : undefined} className={tab(view === "pipeline")}>
        <Icon name="jobs" size={15} /> Pipeline
      </Link>
      <Link href="/status" aria-current={view === "tracker" ? "page" : undefined} className={tab(view === "tracker")}>
        <Icon name="growth" size={15} /> Tracker
      </Link>
    </nav>
  );
}
