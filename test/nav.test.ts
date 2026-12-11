import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASK, firstPage, isSetup, onMore, CAREER, CAREER_HUB, CAREER_HUB_LABEL, CAREER_SETUP, deskOf, DESKS, inCareer, isActive, listed, NAV, PHONE_TABS, CAREER_BEFORE_APPLY, CAREER_AFTER_APPLY } from "@/components/navItems";
import { MAIN_TABS } from "@/lib/domain/layout";

const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("navigation", () => {
  it("is laid out by desk: Daily Desk, Career Desk, System, Data and QA, each with its own color (24 Nov 2026)", () => {
    expect(DESKS.map((d) => [d.label, d.color])).toEqual([
      ["Daily Desk", "var(--c-daily)"],
      ["Career Desk", "var(--c-career)"],
      ["Build Desk", "var(--c-build)"],
      ["System", "var(--c-system)"],
      ["Data", "var(--c-data)"],
      ["QA", "var(--c-qa)"],
      ["Usage", "var(--c-usage)"],
    ]);
    expect(DESKS.find((d) => d.id === "daily")!.items.map((i) => i.label)).toEqual(["Briefs", "Growth", "Calendar", "Plan", "Inbox", "News", "Renewals", "People", "Projects", "Setup"]);
    // Renewals and Projects are off the menu (owner's choice, 25 Nov 2026): not listed in the sidebar or
    // on More, but still pages of the Daily Desk, so the brief's links to Renewals keep their desk color.
    const daily = DESKS.find((d) => d.id === "daily")!;
    // The Daily Desk's tabs (29 Nov 2026): Briefs, Calendar, Plan, People. Inbox and News are kept as pages, off the tabs.
    expect(listed(daily).map((i) => i.label)).toEqual(["Briefs", "Growth", "Calendar", "Plan", "People", "Setup"]);
    expect([deskOf("/inbox")?.id, deskOf("/news")?.id, deskOf("/calendar")?.id]).toEqual(["daily", "daily", "daily"]);
    // On a phone, Setup is reached from More only; every desk's Setup is still on More and in the sidebar.
    expect(DESKS.every((d) => !listed(d).some((i) => i.href.endsWith("setup") || i.href === "/settings") || listed(d).some(isSetup))).toBe(true);
    expect(read("components/Nav.tsx")).toContain("filter((i) => !isSetup(i))");
    // Ask Atlas is above the desks, under the logo (25 Nov 2026), and keeps its phone tab.
    expect(NAV[0]).toBe(ASK);
    expect(DESKS.some((d) => d.items.some((i) => i.href === "/ask"))).toBe(false);
    expect(read("components/Nav.tsx")).toContain("href={ASK.href}");
    expect(deskOf("/renewals")?.id).toBe("daily");
    expect(deskOf("/projects")?.id).toBe("daily");
    expect(DESKS.filter((d) => d.id !== "daily").every((d) => listed(d).length === d.items.length)).toBe(true);
    for (const page of ["daily/setup", "data/setup", "qa/setup", "usage", "usage/setup"]) expect(read(`app/(app)/${page}/page.tsx`)).toContain("getContext()");
    expect(read("components/Nav.tsx")).toContain("listed(desk).map(");
    expect(read("app/(app)/more/page.tsx")).toContain("onMore(desk).map(");
    // More lists Inbox and News under the Daily Desk (29 Nov 2026), off the tabs and the sidebar; Setup stays last.
    expect(onMore(daily).map((i) => i.label)).toEqual(["Briefs", "Growth", "Calendar", "Plan", "Inbox", "News", "People", "Setup"]);
    expect(DESKS.find((d) => d.id === "career")!.items.map((i) => i.label)).toEqual(["Market", "Target Roles", "Career Map", "Resumes", "Apply", "Pipeline + Tracker", "Setup"]);
    expect(DESKS.find((d) => d.id === "data")!.items.map((i) => i.label)).toEqual(["Data Pipeline", "Setup"]);
    expect(DESKS.find((d) => d.id === "qa")!.items.map((i) => i.label)).toEqual(["QA review", "Evals", "Setup"]);
    expect(DESKS.find((d) => d.id === "system")!.items.map((i) => i.label)).toEqual(["Mission Control", "Your team", "Connectors", "Setup"]);
    expect(DESKS.find((d) => d.id === "usage")!.items.map((i) => i.label)).toEqual(["AI usage", "Setup"]);
    // Every section ends with its Setup, under the gear (25 Nov 2026). Build has nothing to set up yet (29 Nov 2026).
    expect(DESKS.find((d) => d.id === "build")!.items.map((i) => i.label)).toEqual(["Build", "Stack", "Command line", "Python"]);
    expect(DESKS.filter((d) => d.id !== "build").map((d) => [d.id, d.items.at(-1)!.href, d.items.at(-1)!.icon])).toEqual([
      ["daily", "/daily/setup", "settings"],
      ["career", "/career/setup", "settings"],
      ["system", "/settings", "settings"],
      ["data", "/data/setup", "settings"],
      ["qa", "/qa/setup", "settings"],
      ["usage", "/usage/setup", "settings"],
    ]);
    // A Setup page lights its own entry, not the section's first page.
    expect([isActive("/data/setup", "/data"), isActive("/data/setup", "/data/setup"), isActive("/data", "/data")]).toEqual([false, true, true]);
    expect([isActive("/usage/setup", "/usage"), isActive("/qa/setup", "/qa"), isActive("/usage", "/usage")]).toEqual([false, false, true]);
    expect([deskOf("/daily/setup")?.id, deskOf("/usage")?.id, deskOf("/usage/setup")?.id, deskOf("/settings")?.id]).toEqual(["daily", "usage", "usage", "system"]);
    // The phone's bar: Today, the Career hub and Ask Atlas, then More (which lists every desk).
    expect(PHONE_TABS.map((n) => [n.label, n.href])).toEqual([["Today", "/"], ["Career", "/career/market"], ["Build", "/build"]]);
    // A main tab opens its desk's first page (29 Nov 2026): Career opens on Market.
    expect(DESKS.map((d) => firstPage(d).href)).toEqual(["/", "/career/market", "/build", "/mission", "/data", "/qa", "/usage"]);
    expect(PHONE_TABS.every((n) => n.mobile)).toBe(true);
    // The four tabs the QA bot's weekly review counts are still pages.
    for (const t of MAIN_TABS) expect(NAV.some((n) => n.href === t.href), t.label).toBe(true);
    expect(read("components/Nav.tsx")).toContain("DESKS.map((desk)");
    expect(read("app/(app)/more/page.tsx")).toContain("DESKS.map((desk)");
    expect(read("app/(app)/layout.tsx")).toContain("<DeskStripe />");
  });

  it("knows which desk every page belongs to, older and nested pages included", () => {
    const desk = (p: string) => deskOf(p)?.id ?? null;
    expect([desk("/"), desk("/inbox"), desk("/people/abc"), desk("/ask")]).toEqual(["daily", "daily", "daily", null]);
    expect([desk("/career"), desk("/applications/demo-app-1"), desk("/status"), desk("/career/setup"), desk("/jobs"), desk("/roles")]).toEqual(["career", "career", "career", "career", "career", "career"]);
    // Growth is on the Daily Desk, after Briefs (29 Nov 2026).
    expect(desk("/growth")).toBe("daily");
    // A desk's Setup is its last entry, with the gear (25 Nov 2026).
    expect(CAREER_SETUP).toMatchObject({ href: "/career/setup", label: "Setup", icon: "settings" });
    expect(DESKS.find((d) => d.id === "career")!.items.at(-1)).toBe(CAREER_SETUP);
    expect([desk("/data"), desk("/evals"), desk("/qa")]).toEqual(["data", "qa", "qa"]);
    expect([desk("/mission"), desk("/team"), desk("/connectors"), desk("/settings")]).toEqual(["system", "system", "system", "system"]);
    expect(desk("/more")).toBeNull();
  });

  it("keeps Inbox, Plan and Mission Control under More, so a phone reaches them", () => {
    for (const href of ["/inbox", "/plan", "/mission"]) expect(NAV.find((n) => n.href === href)?.mobile).toBe(false);
  });

  it("orders Apply as fits, then the one Apply Queue, and sends old links there", () => {
    expect(NAV.some((n) => n.href === "/approvals")).toBe(false);
    const career = read("app/(app)/(career)/career/page.tsx");
    const queue = career.indexOf("<ApprovalQueue ctx={ctx}");
    // Good fits is the one list you decide from, first on the page; the Apply Queue is under it.
    expect(career.indexOf("id={FITS_ID}")).toBeGreaterThan(career.indexOf("<PageHeader"));
    expect(career.indexOf("id={FITS_ID}")).toBeLessThan(queue);
    // Atlas no longer applies for you (23 Nov 2026): no auto lane, and no "Apply on MacBook".
    expect(career).not.toContain("ApplyLaneCard");
    expect(career).not.toContain('title="Apply today"');
    expect(read("components/ApprovalQueue.tsx")).toContain("title={`${APPLY_QUEUE} (${pending.length})`}");
    expect(read("components/ApprovalQueue.tsx")).not.toContain("Apply on MacBook");
    expect(read("components/ApprovalQueue.tsx")).not.toContain("Approval Queue (");
    expect(read("app/(app)/approvals/page.tsx")).toContain("redirect(APPROVALS_HREF)");
    expect(read("components/ApprovalQueue.tsx")).toContain('APPROVALS_HREF = "/career#approvals"');
    expect(read("components/client/CareerActions.tsx")).toContain('href="/career#approvals"');
    // Inbox no longer holds the queue; it only points at it while something waits.
    const inbox = read("app/(app)/inbox/page.tsx");
    expect(inbox).not.toContain("<ApprovalQueue");
    expect(inbox).toContain("href={APPROVALS_HREF}");
  });

  it("gives Career its tabs in the owner's order (29 Nov 2026), Pipeline and Tracker in one tab", () => {
    expect([...CAREER_BEFORE_APPLY.map((j) => j.label), CAREER_HUB_LABEL, ...CAREER_AFTER_APPLY.map((j) => j.label), CAREER_SETUP.label]).toEqual(["Market", "Target Roles", "Career Map", "Resumes", "Apply", "Pipeline + Tracker", "Setup"]);
    expect([...CAREER, CAREER_SETUP].map((j) => j.href)).toEqual(["/career/market", "/career/roles", "/career/map", "/career/resumes", "/applications", "/career/setup"]);
    // The phone's row of tabs is the desk's own list (DeskNav), so it follows this order, Growth included.
    expect(listed(DESKS.find((d) => d.id === "career")!).map((j) => j.label)).toEqual(["Market", "Target Roles", "Career Map", "Resumes", "Apply", "Pipeline + Tracker", "Setup"]);
    expect(read("components/Nav.tsx")).toContain("export function DeskNav");
    // Both views carry the toggle between them.
    for (const page of ["applications", "status"]) expect(read(`app/(app)/(career)/${page}/page.tsx`)).toContain("<PipelineToggle view=");
    // Every Career page is its own link in the Career Desk.
    for (const j of CAREER) expect(NAV.some((n) => n.href === j.href)).toBe(true);
    expect(NAV.some((n) => n.href === "/growth")).toBe(true);
    // Your fixed answers are on Setup; Apply is only for applying. The test application went with the removed form bot.
    expect(read("app/(app)/(career)/career/page.tsx")).not.toContain("<EligibilityAnswers");
    expect(read("app/(app)/(career)/career/setup/page.tsx")).toContain("<EligibilityAnswers");
    expect(read("app/(app)/(career)/career/setup/page.tsx")).toContain("<ProfileAnswers");
    expect(read("app/(app)/(career)/career/setup/page.tsx")).not.toContain("ApplyTestCard");
  });

  it("lights Apply on the hub only, and each Career page on its own pages and the older ones behind it", () => {
    for (const path of [CAREER_HUB, "/status", "/career/setup", "/roles", "/applications", "/jobs"]) expect(inCareer(path)).toBe(true);
    for (const path of ["/growth", "/plan", "/"]) expect(inCareer(path)).toBe(false);
    expect([isActive(CAREER_HUB, CAREER_HUB), isActive("/career/resume/abc", CAREER_HUB), isActive("/status", CAREER_HUB), isActive("/career/market", CAREER_HUB)]).toEqual([true, true, false, false]);
    expect(isActive("/growth", "/growth")).toBe(true);
    // Pipeline + Tracker is one tab: lit on the list, on each application's page, and on Tracker.
    expect([isActive("/applications", "/applications"), isActive("/applications/demo-app-1", "/applications"), isActive("/status", "/applications")]).toEqual([true, true, true]);
    expect([isActive("/roles", "/career/setup"), isActive("/jobs", "/career/setup"), isActive("/applications", "/career/setup")]).toEqual([true, true, false]);
  });

  it("matches whole path segments only", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/inbox", "/")).toBe(false);
    expect(isActive("/people/abc", "/people")).toBe(true);
    expect(isActive("/planner", "/plan")).toBe(false);
  });

  it("has no duplicate links", () => {
    const hrefs = NAV.map((n) => n.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
