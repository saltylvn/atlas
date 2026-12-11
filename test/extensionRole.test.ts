import { describe, expect, it } from "vitest";
import { acceptGuess, firstRole, knownRole, roleByRules } from "@/lib/domain/extensionRole";
import type { TargetRole } from "@/lib/domain/targetRoles";

// Atlas Autofill's Role field: rules first, the model only when they cannot decide (25 Nov 2026).

const roles: TargetRole[] = [
  { name: "AI Automation Engineer", titles: ["automation engineer", "ai automation"] },
  { name: "AI Solutions Engineer", titles: ["solutions engineer"] },
  { name: "Software Engineer", titles: ["software engineer"] },
];

describe("The role an application is for", () => {
  it("takes your pick first, then your jobs you want, then the job title", () => {
    expect(roleByRules({ chosen: "ai solutions engineer", queue: ["AI Automation Engineer"], title: "Software Engineer" }, roles)).toEqual({ name: "AI Solutions Engineer", how: "you" });
    expect(roleByRules({ chosen: "", queue: ["", "AI Automation Engineer"], title: "Software Engineer" }, roles)).toEqual({ name: "AI Automation Engineer", how: "queue" });
    expect(roleByRules({ title: "Solutions Engineer, Platform" }, roles)).toEqual({ name: "AI Solutions Engineer", how: "title" });
  });

  it("ignores a pick or a queue role that is not one of yours", () => {
    expect(roleByRules({ chosen: "Astronaut", queue: ["Data Scientist"], title: "Software Engineer II" }, roles)).toEqual({ name: "Software Engineer", how: "title" });
  });

  it("leaves it to the model when the title matches none of your roles", () => {
    expect(roleByRules({ title: "Member of Technical Staff" }, roles)).toBeNull();
    expect(roleByRules({ title: "" }, roles)).toBeNull();
  });

  it("keeps the model's guess only when it names one of your roles, else your first role", () => {
    expect(acceptGuess("software engineer", roles)).toEqual({ name: "Software Engineer", how: "ai" });
    expect(acceptGuess("Product Manager", roles)).toBeNull();
    expect(acceptGuess("", roles)).toBeNull();
    expect(firstRole(roles)).toEqual({ name: "AI Automation Engineer", how: "first" });
    expect(firstRole([])).toBeNull();
    expect(knownRole("  AI AUTOMATION ENGINEER ", roles)).toBe("AI Automation Engineer");
  });
});
