import { describe, expect, it } from "vitest";
import { careerPrefs } from "@/lib/agents/career";
import { roleFor } from "@/lib/domain/careerAgent";
import { applyRoleEdits, asTargetRoles, currentName, MAX_TITLES, roleDefs, type RoleDef } from "@/lib/domain/roleDefs";
import { DEFAULT_SETTINGS } from "@/lib/data/store";

// Target roles live in Atlas (25 Nov 2026): names you can change, titles you can edit, an order
// you set. Notion is for notes and planning.

const SAVED = ["Software Engineer 1", "AI Solutions Engineer", "AI Automation Engineer"];
const fromNames = () => roleDefs({ careerRoles: SAVED });
// As the editor sends them: each title under one role only, at most MAX_TITLES a role (29 Nov 2026).
const edits = (defs: RoleDef[]) => {
  const taken = new Set<string>();
  return defs.map((d) => {
    const titles = d.titles.filter((t) => !taken.has(t)).slice(0, MAX_TITLES);
    titles.forEach((t) => taken.add(t));
    return { id: d.id, name: d.name, titles };
  });
};

describe("Your roles before the first edit", () => {
  it("are read from the older list of names, each with the built-in role's titles", () => {
    const defs = fromNames();
    expect(defs.map((d) => [d.id, d.name])).toEqual([
      ["software-engineer-1", "Software Engineer 1"],
      ["ai-solutions-engineer", "AI Solutions Engineer"],
      ["ai-automation-engineer", "AI Automation Engineer"],
    ]);
    expect(defs[0]!.titles).toContain("full stack engineer");
    expect(defs[0]!.exclude).toEqual(["workflow", "automation", "solutions"]);
    // The matchers see exactly what they saw before.
    expect(roleFor("Backend Engineer", asTargetRoles(defs))?.name).toBe("Software Engineer 1");
  });

  it("ignore saved records that do not hold up, and fall back to the names", () => {
    expect(roleDefs({ careerRoles: SAVED, careerRoleDefs: [{ id: "BAD ID", name: "x" }] }).map((d) => d.name)).toEqual(SAVED);
  });
});

describe("Editing your roles", () => {
  it("renames a role: it keeps its id and titles, remembers the old name, and still matches", () => {
    const before = fromNames();
    const res = applyRoleEdits(before, edits(before).map((e, i) => (i === 0 ? { ...e, name: "Software Engineer" } : e)));
    if (!res.ok) throw new Error(res.error);
    expect(res.defs[0]).toMatchObject({ id: "software-engineer-1", name: "Software Engineer", formerNames: ["Software Engineer 1"] });
    expect(res.defs[0]!.titles).toEqual(edits(before)[0]!.titles);
    expect(roleFor(res.defs[0]!.titles[0]!, asTargetRoles(res.defs))?.name).toBe("Software Engineer");
    // Records and resumes filed under the old name find the role as it is named now.
    expect(currentName(res.defs, "Software Engineer 1")).toBe("Software Engineer");
    expect(currentName(res.defs, "software engineer 1")).toBe("Software Engineer");
    expect(currentName(res.defs, "Data Engineer")).toBe("Data Engineer");
  });

  it("reorders, edits titles, and adds a built-in role or one of your own", () => {
    const before = fromNames();
    const [a, b, c] = edits(before);
    const res = applyRoleEdits(before, [{ ...c!, titles: ["GTM Engineer", "gtm engineer", "Revenue & Ops Engineer"] }, a!, b!, { name: "AI Forward Deployed Engineer", titles: [], basedOn: "AI Forward Deployed Engineer" }, { name: "Developer Advocate", titles: [] }]);
    if (!res.ok) throw new Error(res.error);
    expect(res.defs.map((d) => d.name)).toEqual(["AI Automation Engineer", "Software Engineer 1", "AI Solutions Engineer", "AI Forward Deployed Engineer", "Developer Advocate"]);
    // Titles are cleaned the way they are matched, and repeats dropped.
    expect(res.defs[0]!.titles).toEqual(["gtm engineer", "revenue and ops engineer"]);
    expect(res.defs[3]!.titles).toContain("forward deployed engineer");
    // A role of your own matches its name until you add titles.
    expect(res.defs[4]).toMatchObject({ id: "developer-advocate", titles: ["developer advocate"], formerNames: [] });
  });

  it("refuses an empty list, a missing name, two roles with one name, and too many roles", () => {
    const before = fromNames();
    expect(applyRoleEdits(before, [])).toMatchObject({ ok: false });
    expect(applyRoleEdits(before, [{ name: " x ", titles: [] }])).toMatchObject({ ok: false, error: "Each role needs a name of 2 to 60 characters." });
    expect(applyRoleEdits(before, [{ name: "Data Engineer", titles: [] }, { name: "data  engineer", titles: [] }])).toMatchObject({ ok: false });
    expect(applyRoleEdits(before, Array.from({ length: 8 }, (_, i) => ({ name: `Role ${i}`, titles: [] })))).toMatchObject({ ok: false });
  });

  it("is what every Career agent reads once saved", () => {
    const before = fromNames();
    const res = applyRoleEdits(before, edits(before).map((e, i) => (i === 1 ? { ...e, name: "Solutions Engineer" } : e)));
    if (!res.ok) throw new Error(res.error);
    const settings = { ...DEFAULT_SETTINGS, careerRoles: res.defs.map((d) => d.name), careerRoleDefs: res.defs };
    expect(careerPrefs(settings).roles.map((r) => r.name)).toEqual(["Software Engineer 1", "Solutions Engineer", "AI Automation Engineer"]);
    expect(roleDefs(settings)).toEqual(res.defs);
  });

  it("keeps each job title under one role, and at most ten titles a role", () => {
    const before = fromNames();
    const [a, b] = edits(before);
    const twice = applyRoleEdits(before, [{ ...a!, titles: ["software engineer", "integration engineer"] }, { ...b!, titles: ["Integration Engineer", "solutions engineer"] }]);
    expect(twice).toEqual({ ok: false, error: `"integration engineer" is under both ${a!.name} and ${b!.name}. A job title belongs to one role: keep it under one.` });
    const eleven = Array.from({ length: MAX_TITLES + 1 }, (_, i) => `title number ${i}`);
    expect(applyRoleEdits(before, [{ ...a!, titles: eleven }])).toEqual({ ok: false, error: `${a!.name} has 11 job titles. Keep 10 at most: remove some or move them to another role.` });
    // A built-in role added below starts from its titles no role above has, ten at most.
    const added = applyRoleEdits(before, [a!, { name: "AI Solutions Engineer", titles: [], basedOn: "AI Solutions Engineer" }]);
    if (!added.ok) throw new Error(added.error);
    expect(added.defs[1]!.titles.length).toBeLessThanOrEqual(MAX_TITLES);
    expect(added.defs[1]!.titles.some((t) => a!.titles.includes(t))).toBe(false);
  });
});
