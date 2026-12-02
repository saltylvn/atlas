import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseStore } from "@/lib/data/supabase";

// Found 25 Nov 2026: the settings row read "updated 20 Nov" after settings were saved that day.
// The column's default applies to the first insert only, the table has no trigger, and the save
// did not send the column.

const OWNER = "00000000-0000-4000-8000-000000000001";

/** A client that returns one stored settings row and records what a save writes. */
function fakeClient(stored: Record<string, unknown>) {
  const writes: { table: string; row: Record<string, unknown>; options: unknown }[] = [];
  const db = {
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq"]) chain[m] = () => chain;
      chain.maybeSingle = async () => ({ data: { data: stored }, error: null });
      chain.upsert = async (row: Record<string, unknown>, options: unknown) => (writes.push({ table, row, options }), { error: null });
      return chain;
    },
  } as unknown as SupabaseClient;
  return { db, writes };
}

describe("Saving settings", () => {
  afterEach(() => vi.useRealTimers());

  it("stamps the time of the save, so the row says when it last changed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T17:50:00.000Z"));
    const { db, writes } = fakeClient({ careerTargetSalary: 100_000 });
    const next = await createSupabaseStore(db, OWNER).settings.update({ careerTargetSalary: 110_000 });
    expect(next.careerTargetSalary).toBe(110_000);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ table: "settings", options: { onConflict: "owner_id" }, row: { owner_id: OWNER, updated_at: "2026-11-25T17:50:00.000Z" } });
    expect((writes[0]!.row.data as { careerTargetSalary: number }).careerTargetSalary).toBe(110_000);
  });
});
