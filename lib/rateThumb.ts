import "server-only";
import { audit } from "@/lib/audit";
import type { Store } from "@/lib/data/store";
import { PERFECT, thumbStep, type Thumb, type ThumbStep } from "@/lib/domain/applications";
import type { JobMatch } from "@/lib/domain/types";

// A thumb on a match, carried out: the rating, the match's status (the rule is `thumbStep`,
// pure) and the audit trail. Nothing is created beyond that: you apply on the company's
// site yourself, then log it in the Pipeline.

export async function applyThumb(store: Store, match: JobMatch, thumb: Thumb): Promise<ThumbStep> {
  const step = thumbStep(match, thumb);
  // Read before the update: a store may hand back the same object it then changes.
  const wasPerfect = match.rating === PERFECT;
  try {
    await store.jobMatches.update(match.id, { rating: thumb, status: step.status });
  } catch (err) {
    // A database that does not know Perfect fit yet (its migration has not run): keep the
    // thumbs-up, which it does know, and say so. Anything else is a real failure.
    if (thumb !== PERFECT) throw err;
    await store.jobMatches.update(match.id, { rating: 1, status: step.status });
    return { ...step, note: "Saved as a 👍. Perfect fit needs the newest database update; try it again after the next deploy." };
  }
  if (thumb === PERFECT && !wasPerfect) await audit(store, { actor: "owner", action: "career.perfect-fit", target: match.company.slice(0, 120), detail: match.title.slice(0, 200), outcome: "success" });
  return step;
}
