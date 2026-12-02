import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "@/lib/context";
import { createSupabaseStore } from "@/lib/data/supabase";
import type { TechPosting } from "@/lib/domain/techMarket";
import { forgetTech, recentTech, TECH_HOLD_MS } from "@/lib/marketData";
import { ttlMemo } from "@/lib/memo";

// Audit of 25 Nov 2026, PR 5: the Market page read every stored posting (2,385 rows, about 1 MB)
// from the database on every view, one page of 1,000 after another.

const OWNER = "00000000-0000-4000-8000-000000000001";

describe("A memo with a time limit", () => {
  it("reads once inside the limit, and again after it", async () => {
    const memo = ttlMemo<number>(1_000);
    let reads = 0;
    const load = async () => ++reads;
    expect(await memo.get("k", load, 0)).toBe(1);
    expect(await memo.get("k", load, 999)).toBe(1);
    expect(await memo.get("k", load, 1_000)).toBe(2);
    expect(await memo.get("other", load, 1_000)).toBe(3);
  });

  it("callers that ask together share one read", async () => {
    const memo = ttlMemo<number>(1_000);
    let reads = 0;
    const load = () => new Promise<number>((resolve) => setTimeout(() => resolve(++reads), 5));
    expect(await Promise.all([memo.get("k", load, 0), memo.get("k", load, 1)])).toEqual([1, 1]);
  });

  it("does not keep a read that failed", async () => {
    const memo = ttlMemo<number>(1_000);
    await expect(memo.get("k", () => Promise.reject(new Error("down")), 0)).rejects.toThrow("down");
    expect(await memo.get("k", async () => 7, 1)).toBe(7);
  });

  it("forgets by prefix, and never holds more than its limit", async () => {
    const memo = ttlMemo<number>(1_000, 2);
    for (const k of ["a:1", "a:2", "b:1"]) await memo.get(k, async () => 1, 0);
    expect(memo.size()).toBe(2);
    memo.forget("b:");
    expect(memo.size()).toBe(1);
    memo.forget();
    expect(memo.size()).toBe(0);
  });
});

const row = (lastSeen: string, i: number) => ({ fingerprint: `fp${i}`, lastSeen }) as TechPosting;

function fakeCtx(mode: Context["mode"], today = "2026-11-25") {
  const asked: string[] = [];
  const rows = [row("2026-11-25", 1), row("2026-11-20", 2), row("2026-10-30", 3)];
  const store = { techMarket: { since: async (day: string) => (asked.push(day), rows.filter((r) => r.lastSeen >= day)) } } as unknown as Context["store"];
  return { ctx: { mode, userId: mode === "live" ? OWNER : "demo", store, today }, asked };
}

describe("The postings the Market pages read", () => {
  beforeEach(() => {
    forgetTech();
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });

  it("are read once for every tab and page, whatever window each asks for", async () => {
    const { ctx, asked } = fakeCtx("live");
    expect((await recentTech(ctx, "2026-10-21")).map((p) => p.fingerprint)).toEqual(["fp1", "fp2", "fp3"]);
    expect((await recentTech(ctx, "2026-11-19")).map((p) => p.fingerprint)).toEqual(["fp1", "fp2"]);
    expect((await recentTech(ctx, "2026-11-25")).map((p) => p.fingerprint)).toEqual(["fp1"]);
    // One read, of everything kept (60 days).
    expect(asked).toEqual(["2026-09-26"]);
  });

  it("are read again after the Scout writes, on a new day, and after five minutes", async () => {
    const { ctx, asked } = fakeCtx("live");
    await recentTech(ctx, "2026-11-19");
    forgetTech();
    await recentTech(ctx, "2026-11-19");
    await recentTech({ ...ctx, today: "2026-11-26" }, "2026-11-19");
    expect(asked).toHaveLength(3);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + TECH_HOLD_MS + 1);
      await recentTech({ ...ctx, today: "2026-11-26" }, "2026-11-19");
    } finally {
      vi.useRealTimers();
    }
    expect(asked).toHaveLength(4);
  });

  it("are never held in demo mode, where they already live in memory", async () => {
    const { ctx, asked } = fakeCtx("demo");
    await recentTech(ctx, "2026-11-19");
    await recentTech(ctx, "2026-11-19");
    expect(asked).toEqual(["2026-11-19", "2026-11-19"]);
  });
});

/** A client holding `total` postings that records each page asked for and how many were in flight at once. */
function pagedClient(total: number) {
  const ranges: number[] = [];
  let inFlight = 0;
  let most = 0;
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "gte", "order"]) chain[m] = () => chain;
  chain.range = (from: number, to: number) => {
    ranges.push(from);
    most = Math.max(most, ++inFlight);
    return new Promise((resolve) =>
      setTimeout(() => {
        inFlight--;
        resolve({ data: Array.from({ length: Math.max(0, Math.min(total, to + 1) - from) }, (_, i) => ({ fingerprint: `fp${from + i}`, last_seen: "2026-11-25" })), error: null });
      }, 2),
    );
  };
  return { db: { from: () => chain } as unknown as SupabaseClient, ranges, most: () => most };
}

describe("Reading the cleaned postings from the database", () => {
  it("asks for its pages together, not one after another", async () => {
    const { db, ranges, most } = pagedClient(2_385);
    const rows = await createSupabaseStore(db, OWNER).techMarket.since("2026-10-21");
    expect(rows).toHaveLength(2_385);
    expect(new Set(rows.map((r) => r.fingerprint)).size).toBe(2_385);
    expect(ranges).toEqual([0, 1000, 2000, 3000]);
    expect(most()).toBe(4);
  });

  it("keeps reading when the table holds more than one round", async () => {
    const { db, ranges } = pagedClient(4_500);
    expect(await createSupabaseStore(db, OWNER).techMarket.since("2026-10-21")).toHaveLength(4_500);
    expect(ranges).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]);
  });
});
