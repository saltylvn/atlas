// Your target roles, owned by Atlas (owner's decision, 25 Nov 2026): Notion is for notes and
// planning; the roles you hunt for, their names, their order and the job titles each one matches
// live here, in Settings (careerRoleDefs).
//
// A role has a stable id. Its name is a label you can change: the role keeps its id and the job
// titles it matches, and the old name is kept (formerNames), so records and resumes filed under it
// still find the role. Before the first edit, the list is read from the older careerRoles names,
// each mapped onto the built-in role it stands for.
//
// Pure: settings in, roles out. No I/O.

import { z } from "zod";
import { MAX_ROLES, ROLE_OPTIONS, rolesFrom, type TargetRole } from "./targetRoles";
import type { Settings } from "./types";

export interface RoleDef {
  id: string;
  name: string;
  /** Job-title phrases that count as this role, lowercase, most exact first. */
  titles: string[];
  /** Words that keep a title out of this role even when a phrase matches. */
  exclude?: string[];
  /** Names this role had before, newest first. */
  formerNames: string[];
}

const Name = z.string().trim().min(2).max(60);

/**
 * The most job titles one role matches (owner's rule, 29 Nov 2026), and each title belongs to
 * one role only: a posting then counts toward exactly one of your roles. Lists saved before the
 * rule keep working until you next save them.
 */
export const MAX_TITLES = 10;
const Phrase = z.string().trim().min(2).max(60);
const Def = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,48}$/),
  name: Name,
  titles: z.array(Phrase).min(1).max(40),
  exclude: z.array(Phrase).max(10).optional(),
  formerNames: z.array(Name).max(10).default([]),
});
const Defs = z.array(Def).min(1).max(MAX_ROLES);

/** Lowercase words and spaces only, the way titles are matched. */
export const phrase = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9+]+/g, " ").replace(/\s+/g, " ").trim();
const slug = (s: string) => phrase(s).replace(/\+/g, "plus").replace(/ /g, "-").slice(0, 40) || "role";
const same = (a: string, b: string) => phrase(a) === phrase(b);

/** Your roles, in order: as you edited them, or (before any edit) from the older list of names. */
export function roleDefs(s: Pick<Settings, "careerRoleDefs" | "careerRoles">): RoleDef[] {
  const saved = Defs.safeParse(s.careerRoleDefs);
  if (saved.success) return saved.data;
  const used = new Set<string>();
  return rolesFrom(s.careerRoles).map((r) => {
    let id = slug(r.name);
    while (used.has(id)) id = `${id}-x`;
    used.add(id);
    return { id, name: r.name, titles: [...r.titles], ...(r.exclude ? { exclude: [...r.exclude] } : {}), formerNames: [] };
  });
}

/** What the matchers read: each role's name, titles and excluded words. */
export const asTargetRoles = (defs: readonly RoleDef[]): TargetRole[] => defs.map((d) => ({ name: d.name, titles: d.titles, ...(d.exclude?.length ? { exclude: d.exclude } : {}) }));

/** The current name for any name a role has had, so older records and resume names find their role. */
export function currentName(defs: readonly RoleDef[], name: string): string {
  return defs.find((d) => same(d.name, name) || d.formerNames.some((f) => same(f, name)))?.name ?? name;
}

/** One role as the editor sends it: an existing role by id, or a new one. */
export interface RoleEdit {
  id?: string;
  name: string;
  /** Job titles it matches, as typed (comma separated in the form). */
  titles: string[];
  /** For a new role: the built-in role whose titles it starts from. */
  basedOn?: string;
}

/**
 * Your list after an edit, in the order given: names checked and unique, titles cleaned, a
 * renamed role keeping its id and its old name. Returns why when the list cannot stand.
 */
export function applyRoleEdits(current: readonly RoleDef[], edits: readonly RoleEdit[]): { ok: true; defs: RoleDef[] } | { ok: false; error: string } {
  if (edits.length === 0 || edits.length > MAX_ROLES) return { ok: false, error: `Keep between 1 and ${MAX_ROLES} roles.` };
  const byId = new Map(current.map((d) => [d.id, d]));
  const used = new Set<string>();
  const out: RoleDef[] = [];
  for (const e of edits) {
    const name = e.name.trim().replace(/\s+/g, " ");
    if (!Name.safeParse(name).success) return { ok: false, error: "Each role needs a name of 2 to 60 characters." };
    if (out.some((d) => same(d.name, name))) return { ok: false, error: `Two roles are named ${name}. Give each its own name.` };
    const before = e.id ? byId.get(e.id) : undefined;
    const base = before ?? ROLE_OPTIONS.find((r) => e.basedOn && same(r.name, e.basedOn));
    const typed = [...new Set(e.titles.map(phrase).filter((t) => t.length >= 2 && t.length <= 60))];
    if (typed.length > MAX_TITLES) return { ok: false, error: `${name} has ${typed.length} job titles. Keep ${MAX_TITLES} at most: remove some or move them to another role.` };
    const taken = new Map(out.flatMap((d) => d.titles.map((t) => [t, d.name] as const)));
    const clash = typed.find((t) => taken.has(t));
    if (clash) return { ok: false, error: `"${clash}" is under both ${taken.get(clash)} and ${name}. A job title belongs to one role: keep it under one.` };
    // A new role from a built-in one starts from its titles that no role above already has, up to the most.
    const titles = typed.length ? typed : base ? base.titles.filter((t) => !taken.has(t)).slice(0, MAX_TITLES) : [phrase(name)];
    if (titles.length === 0) return { ok: false, error: `${name} has no job titles left: every one is under a role above it. Add a title of its own.` };
    let id = before?.id ?? slug(name);
    while (!before && (byId.has(id) || used.has(id))) id = `${id}-x`;
    used.add(id);
    const formerNames = before && !same(before.name, name) ? [before.name, ...before.formerNames.filter((f) => !same(f, name))].slice(0, 10) : (before?.formerNames ?? []);
    out.push({ id, name, titles, ...(base?.exclude?.length ? { exclude: [...base.exclude] } : {}), formerNames });
  }
  return { ok: true, defs: out };
}
