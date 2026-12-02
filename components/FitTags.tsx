import { FIT_AREA_LABEL, FIT_LEVEL_LABEL, type FitTag, type FitTone } from "@/lib/domain/fitRules";
import { Pill } from "@/components/ui";

// One pill per fit area on a job (lib/domain/fitRules.ts), the same on every page: what the
// posting names, colored by your rule, with a symbol so color never carries it alone.

const TONE: Record<FitTone, { color: string; mark: string }> = {
  must: { color: "var(--c-green)", mark: "✓" },
  prefer: { color: "var(--c-green)", mark: "✓" },
  avoid: { color: "var(--c-orange)", mark: "~" },
  never: { color: "var(--c-red)", mark: "✕" },
  none: { color: "var(--c-grey)", mark: "" },
};
/** The worst tone in a tag colors it: Never over Prefer to avoid over Must have and Prefer. */
const RANK: FitTone[] = ["never", "avoid", "must", "prefer", "none"];
const SHOWN = 3;

export function FitTags({ tags }: { tags: FitTag[] }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Fit by area">
      {tags.map((t) => {
        const label = FIT_AREA_LABEL[t.area];
        if (!t.listed)
          return (
            <li key={t.area}>
              <Pill color="var(--c-grey)" className="opacity-80">
                {label}: {t.checked ? "not listed" : "not checked"}
              </Pill>
            </li>
          );
        const tone = RANK.find((r) => t.items.some((i) => i.tone === r)) ?? "none";
        const name = (i: { name: string; tone: FitTone }) => `${i.name}${TONE[i.tone].mark ? ` ${TONE[i.tone].mark}` : ""}`;
        const why = t.items.map((i) => `${i.name}: ${i.tone === "none" ? "no rule" : FIT_LEVEL_LABEL[i.tone]}`).join(", ");
        return (
          <li key={t.area} title={why}>
            <Pill color={TONE[tone].color} className={tone === "prefer" ? "bg-transparent" : ""}>
              {label}: {t.items.slice(0, SHOWN).map(name).join(", ")}
              {t.items.length > SHOWN && ` +${t.items.length - SHOWN}`}
              <span className="sr-only"> ({why})</span>
            </Pill>
          </li>
        );
      })}
    </ul>
  );
}
