import { describe, expect, it } from "vitest";
import { allDocs, CHECKED, CLI, daysSinceChecked, DESIGN_WORKSHEET, PATTERNS, PYTHON, STACK, STAGES, STALE_DAYS } from "@/lib/domain/buildKit";
import { localDate } from "@/lib/domain/dates";

// The Build desk's content (29 Nov 2026): written in the repo, checked against official docs.

describe("The Build desk's content", () => {
  it("walks the cycle in order, each stage with a checklist to finish it", () => {
    expect(STAGES.map((s) => s.id)).toEqual(["plan", "design", "build", "test", "ship", "review"]);
    for (const s of STAGES) {
      expect(s.checklist.length, s.id).toBeGreaterThanOrEqual(3);
      expect(s.consider.length, s.id).toBeGreaterThanOrEqual(2);
    }
    expect(DESIGN_WORKSHEET.map((d) => d.title)).toEqual(expect.arrayContaining(["Requirements", "Failure", "Security", "Trade-offs"]));
    expect(PATTERNS.length).toBeGreaterThanOrEqual(8);
  });

  it("links only to official docs over https, with unique ids and commands", () => {
    for (const url of allDocs()) expect(url, url).toMatch(/^https:\/\/[a-z0-9.-]+\.(org|com|dev|io|app|net)(\/|$)/);
    const ids = [...CLI.map((c) => c.id), ...PYTHON.map((p) => p.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const cmds = CLI.flatMap((g) => g.commands.map((c) => c.cmd));
    expect(new Set(cmds).size).toBe(cmds.length);
    expect(STACK.every((s) => s.whenNot && s.alternative)).toBe(true);
  });

  it("warns on every command that deletes, overwrites or ships", () => {
    const risky = CLI.flatMap((g) => g.commands).filter((c) => /\brm\b|restore|--force|merge|db push|db reset|env pull/.test(c.cmd));
    expect(risky.length).toBeGreaterThan(0);
    for (const c of risky) expect(c.careful, c.cmd).toBeTruthy();
  });

  it("is due for a re-check after six months, so it never quietly drifts", () => {
    // Fails on purpose once the content is older than STALE_DAYS: check the docs again and update CHECKED.
    expect(daysSinceChecked(localDate(new Date(), "America/Denver"))).toBeLessThan(STALE_DAYS);
    expect(daysSinceChecked(CHECKED)).toBe(0);
  });
});
