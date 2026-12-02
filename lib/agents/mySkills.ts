import "server-only";
import type { Context } from "@/lib/context";
import type { MySkills } from "@/lib/domain/mySkills";
import { skillsYouHave } from "@/lib/domain/mySkills";
import { skillEvidence } from "@/lib/domain/portfolio";
import { extractSkills } from "@/lib/domain/skills";

// The one place that answers "what skills do you have": ticked in Settings, named on a
// resume, or shown by a GitHub project. Each read that fails falls back to empty, so the
// answer is at worst the ticked skills; it never throws.

export async function loadMySkills(ctx: Pick<Context, "store" | "settings">): Promise<MySkills> {
  const ticked = ctx.settings.careerSkills ?? [];
  const [repos, resumeRows] = await Promise.all([
    ctx.store.portfolio.list().catch(() => []),
    ctx.store.knowledge.bySource("resume", 200).catch(() => []),
  ]);
  const evidence = skillEvidence(repos, extractSkills(resumeRows.map((r) => r.content).join("\n")), ticked);
  return { have: skillsYouHave(evidence), evidence, ticked };
}
