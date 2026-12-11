// Truth, in code (docs/AGENT-ARCHITECTURE.md). Every claim an agent writes about you must be in
// your own material: a number or a skill that is not is flagged, and a draft with a flagged
// claim cannot be saved. The Coach uses these. Pure.
//
//   requirementsOf  the job's must-haves: the skills it names, at most eight
//   traceClaims     claims that are not in your material

import { extractSkills } from "./skills";
import { numbersIn } from "./careerMap";

export const MAX_REQUIREMENTS = 8;

/** The job's must-haves: the skills its posting named, else the skills its title names; at most eight. */
export function requirementsOf(title: string, jobSkills: readonly string[] = []): string[] {
  const skills = jobSkills.length ? [...jobSkills] : extractSkills(title);
  return [...new Set(skills)].slice(0, MAX_REQUIREMENTS);
}

export interface Flag {
  text: string;
  why: string;
}

const sentences = (s: string) =>
  s
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Claims that are not in your material: a sentence with a number your material never states,
 * or a skill your material never names. `material` is your resumes, projects and skills list.
 */
export function traceClaims(text: string, material: string): Flag[] {
  const haveNumbers = new Set(numbersIn(material));
  const haveSkills = new Set(extractSkills(material).map((s) => s.toLowerCase()));
  const flags: Flag[] = [];
  for (const s of sentences(text)) {
    const missingNumbers = numbersIn(s).filter((n) => !haveNumbers.has(n));
    const missingSkills = extractSkills(s).filter((k) => !haveSkills.has(k.toLowerCase()));
    if (missingNumbers.length) flags.push({ text: s.slice(0, 200), why: `Numbers not in your material: ${missingNumbers.join(", ")}.` });
    else if (missingSkills.length) flags.push({ text: s.slice(0, 200), why: `Skills not in your material: ${missingSkills.join(", ")}.` });
  }
  return flags;
}
