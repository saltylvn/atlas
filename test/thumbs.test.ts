import { describe, expect, it } from "vitest";
import { applyThumb } from "@/lib/rateThumb";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { thumbStep } from "@/lib/domain/applications";
import type { JobMatch } from "@/lib/domain/types";

const NOW = new Date("2026-11-17T22:00:00Z");

describe("What a thumb means", () => {
  const m = (status: JobMatch["status"] = "new") => ({ status });

  it("👍 puts the job in the jobs you want, and says so", () => {
    expect(thumbStep(m(), 1)).toEqual({ status: "pursuing", note: "Saved to the jobs you want." });
    expect(thumbStep(m("pursuing"), 1).status).toBe("pursuing");
  });

  it("Perfect fit also puts it there, with a note for the Career Mentor", () => {
    expect(thumbStep(m(), 2)).toMatchObject({ status: "pursuing" });
    expect(thumbStep(m(), 2).note).toContain("Perfect fit");
  });

  it("clearing the 👍, or a 👎, takes it back out", () => {
    expect(thumbStep(m("pursuing"), 0)).toEqual({ status: "new", note: "" });
    expect(thumbStep(m("pursuing"), -1)).toEqual({ status: "new", note: "" });
  });

  it("a job already applied to stays applied, whatever the thumb", () => {
    for (const t of [-1, 0, 1, 2] as const) expect(thumbStep(m("applied"), t).status).toBe("applied");
  });
});

function demo() {
  const state = seedState(NOW);
  const store = createMemoryStore(state);
  const match: JobMatch = { id: "m1", key: "k1", title: "AI Engineer", company: "Acme", url: "https://example.com/jobs/1", source: "Greenhouse", location: "Remote", role: "AI Engineer", payText: "$150k", postedAt: null, score: 80, shownOn: "2026-11-17", shownSlot: "morning", rating: 0, status: "new", createdAt: NOW.toISOString() };
  (state.jobMatches ??= []).push(match);
  return { state, store, match };
}

describe("Carrying a thumb out", () => {
  it("👍 sets the rating and status, and nothing else is created", async () => {
    const { store, match } = demo();
    const applications = (await store.applications.list()).length;
    await applyThumb(store, match, 1);
    expect(await store.jobMatches.get("m1")).toMatchObject({ rating: 1, status: "pursuing" });
    expect((await store.applications.list()).length).toBe(applications);
  });

  it("clearing the 👍 puts the job back", async () => {
    const { store, match } = demo();
    await applyThumb(store, match, 1);
    await applyThumb(store, { ...match, status: "pursuing", rating: 1 }, 0);
    expect(await store.jobMatches.get("m1")).toMatchObject({ rating: 0, status: "new" });
  });

  it("Perfect fit is audited once, and kept as a 👍 when the database does not know it yet", async () => {
    const { store, match } = demo();
    await applyThumb(store, match, 2);
    expect((await store.audit.recent(200)).filter((a) => a.action === "career.perfect-fit")).toHaveLength(1);
    const { store: old, match: m2 } = demo();
    const real = old.jobMatches.update.bind(old.jobMatches);
    const picky = { ...old, jobMatches: { ...old.jobMatches, update: async (id: string, patch: { rating?: number; status?: JobMatch["status"] }) => (patch.rating === 2 ? Promise.reject(new Error("check constraint")) : real(id, patch)) } };
    const step = await applyThumb(picky as never, m2, 2);
    expect(step.note).toContain("Saved as a 👍");
    expect(await old.jobMatches.get("m1")).toMatchObject({ rating: 1, status: "pursuing" });
  });

  it("a real database failure is not hidden", async () => {
    const { store, match } = demo();
    const broken = { ...store, jobMatches: { ...store.jobMatches, update: async () => Promise.reject(new Error("database unavailable")) } };
    await expect(applyThumb(broken as never, match, 1)).rejects.toThrow("database unavailable");
  });
});
