import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import type { Store } from "@/lib/data/store";

// Saving a contact's company before the contacts migration is applied (final fix wave, 30 Nov 2026):
// the write fails on the missing column, and the form says what to do instead of throwing.

const h = vi.hoisted(() => ({ store: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/context", () => ({ getContext: async () => ({ store: h.store, mode: "demo", today: "2026-12-01", settings: { timezone: "America/Denver" } }) }));

const NO_COLUMN = "Could not save the company. Apply the contacts migration first, then try again.";
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

describe("contact company writes before the migration", () => {
  let store: Store;
  beforeEach(() => {
    store = createMemoryStore(seedState(new Date("2026-12-01T12:00:00Z")));
    // The database without the column: any write that carries `company` fails.
    const contacts = store.contacts;
    const refuse = (patch: object) => {
      if ("company" in patch) throw new Error('column "company" of relation "contacts" does not exist');
    };
    store.contacts = {
      ...contacts,
      create: async (input) => (refuse(input), contacts.create(input)),
      update: async (cid, patch) => (refuse(patch), contacts.update(cid, patch)),
    };
    h.store = store;
  });

  it("createContact with a company returns a clear error instead of throwing", async () => {
    const { createContact } = await import("@/app/actions/people");
    expect(await createContact(null, form({ name: "Sam", circle: "network", company: "Acme" }))).toEqual({ ok: false, error: NO_COLUMN });
  });

  it("createContact without a company still saves", async () => {
    const { createContact } = await import("@/app/actions/people");
    expect((await createContact(null, form({ name: "Sam", circle: "network" }))).ok).toBe(true);
  });

  it("updateContact with a company returns a clear error instead of throwing", async () => {
    const { updateContact } = await import("@/app/actions/people");
    const c = (await store.contacts.list())[0]!;
    expect(await updateContact(null, form({ id: c.id, name: c.name, circle: c.circle, company: "Acme" }))).toEqual({ ok: false, error: NO_COLUMN });
    expect((await updateContact(null, form({ id: c.id, name: c.name, circle: c.circle }))).ok).toBe(true);
  });
});
