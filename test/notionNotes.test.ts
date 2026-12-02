import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { parseFilters } from "@/lib/domain/askFilters";
import { toChunks, toDocuments } from "@/lib/domain/knowledge";
import { blocksToText, childrenOf, MAX_ROOTS, notesSummary, pageTitle, parseRoots, rowsOf } from "@/lib/domain/notionNotes";

// Your Notion notes in Ask Atlas (29 Nov 2026): read-only, the pages you list on Connectors.

const A = "417a12ce44918121aa6ad70ef3ee7c1a";
const A_ = "417a12ce-4491-8121-aa6a-d70ef3ee7c1a";
const B_ = "418a12ce-4491-81ad-822f-d37c65b11efa";
const C_ = "420a12ce-4491-81ea-9566-cf0257f34fa7";
const D_ = "420a12ce-4491-814b-aae0-f23a45f1b93b";
const rt = (s: string) => [{ plain_text: s }];

describe("Which Notion pages you listed", () => {
  it("reads links of any form and bare ids, drops duplicates, and reports anything else", () => {
    const out = parseRoots(`https://www.notion.so/Atlas-HQ-${A}\nhttps://app.notion.com/p/${A}?pvs=204, ${B_}\nhttps://evil.example/${A}\nnotes`);
    expect(out.ids).toEqual([A_, B_]);
    expect(out.bad).toEqual([`https://evil.example/${A}`, "notes"]);
    expect(parseRoots("").ids).toEqual([]);
    expect(parseRoots(Array.from({ length: 15 }, (_, i) => `${String(i).padStart(2, "0")}${"a".repeat(30)}`).join(" ")).ids).toHaveLength(MAX_ROOTS);
  });
});

describe("Reading a page", () => {
  const blocks = [
    { id: "11111111-1111-1111-1111-111111111111", type: "heading_2", heading_2: { rich_text: rt("Build approach") } },
    { id: "22222222-2222-2222-2222-222222222222", type: "bulleted_list_item", bulleted_list_item: { rich_text: rt("Buy before build") } },
    { id: "33333333-3333-3333-3333-333333333333", type: "column_list", column_list: {}, has_children: true },
    { id: C_, type: "child_page", child_page: { title: "Next Projects" } },
    { id: D_, type: "child_database", child_database: { title: "Plans" } },
    { type: "image", image: { external: { url: "https://example.com/x.png" } } },
    { id: "not-an-id", type: "toggle", toggle: { rich_text: [] }, has_children: true },
    null,
  ];

  it("keeps text only, one line a block, and finds sub-pages, databases and nested blocks", () => {
    expect(blocksToText(blocks)).toBe("Build approach.\n- Buy before build");
    expect(childrenOf(blocks)).toEqual({ pages: [{ id: C_, title: "Next Projects" }], databases: [D_], nested: ["33333333-3333-3333-3333-333333333333"] });
    expect(blocksToText("nope")).toBe("");
  });

  it("reads a page's title and a database's rows, skipping rows in the trash", () => {
    const row = (id: string, title: string, extra = {}) => ({ object: "page", id, properties: { Name: { type: "title", title: rt(title) } }, ...extra });
    expect(pageTitle(row(A_, "Atlas HQ"))).toBe("Atlas HQ");
    expect(rowsOf([row(C_, "Case study"), row(D_, "Old", { in_trash: true }), { object: "data_source", id: B_ }])).toEqual([{ id: C_, title: "Case study" }]);
  });

  it("indexes notes under their path, linked to Connectors, without phone numbers", () => {
    const docs = toDocuments({ notes: [{ id: A_, title: "Builder Workflow", path: "Build / Builder Workflow", text: "Work smart.\nCall 801-555-0142 for nothing." }] }, "America/Denver");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ source: "note", sourceId: `notion:${A_}`, title: "Notion: Build / Builder Workflow", href: "/connectors" });
    expect(docs[0]!.text).not.toMatch(/555/);
    expect(toChunks(docs)[0]!.source).toBe("note");
  });

  it("is found when you ask about plans, brainstorming or your build approach", () => {
    expect(parseFilters("what are my plans for the MCP server?", "2026-11-29", "America/Denver").sources).toContain("note");
    expect(parseFilters("my build approach for agents", "2026-11-29", "America/Denver").sources).toContain("note");
  });

  it("says what a read did in one line", () => {
    expect(notesSummary({ pages: 12, complete: true, failed: 0, upserted: 3, removed: 1 })).toBe("12 pages read, 3 passages new or changed, 1 removed");
    expect(notesSummary({ pages: 1, complete: false, failed: 2, upserted: 0, removed: 0 })).toMatch(/^1 page read, 2 could not be read, stopped at the 120-page/);
  });
});

describe("The read, with Notion mocked", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("@/lib/integrations/notion");
  });

  const notion = (pages: Record<string, { text: string; pages?: { id: string; title: string }[] }>, fail: string[] = []) => {
    vi.doMock("@/lib/integrations/notion", async (orig) => {
      const real = await orig<typeof import("@/lib/integrations/notion")>();
      return {
        ...real,
        notionConfigured: () => true,
        readPageTitle: async (id: string) => (id === A_ ? "Atlas HQ" : "Build"),
        readNotePage: async (id: string) => {
          if (fail.includes(id)) throw new real.NotionError("not_found");
          return { text: pages[id]?.text ?? "", pages: pages[id]?.pages ?? [], databases: [] };
        },
        readDatabaseRows: async () => ({ title: "", rows: [] }),
      };
    });
  };
  const run = async (store: ReturnType<typeof createMemoryStore>, roots: string[], deadline = Date.now() + 10_000) => {
    const { readNotionNotes } = await import("@/lib/knowledge/notionNotes");
    return readNotionNotes(store, { roots }, { deadline, timeZone: "America/Denver", embedBudget: 0 });
  };
  const noteIds = async (store: ReturnType<typeof createMemoryStore>) => [...new Set((await store.knowledge.manifest()).filter((r) => r.source === "note").map((r) => r.sourceId))].sort();

  it("reads each root and its sub-pages, then removes a page you deleted, after a clean full read only", async () => {
    const store = createMemoryStore(seedState(new Date("2026-11-29T18:00:00Z")));
    notion({ [A_]: { text: "Home base for planning.", pages: [{ id: C_, title: "Next Projects" }] }, [C_]: { text: "Build an MCP server." }, [B_]: { text: "Build approach." } });
    const first = await run(store, [A_, B_]);
    expect(first).toMatchObject({ ok: true, pages: 3, complete: true, failed: 0 });
    expect(await noteIds(store)).toEqual([`notion:${A_}`, `notion:${B_}`, `notion:${C_}`].sort());

    // Next Projects moved to the trash, and one root could not be read: nothing is removed.
    vi.resetModules();
    notion({ [A_]: { text: "Home base for planning." }, [B_]: { text: "Build approach." } }, [B_]);
    const partial = await run(store, [A_, B_]);
    expect(partial).toMatchObject({ failed: 1, removed: 0 });
    expect(await noteIds(store)).toHaveLength(3);

    // A clean read without it removes it.
    vi.resetModules();
    notion({ [A_]: { text: "Home base for planning." }, [B_]: { text: "Build approach." } });
    const clean = await run(store, [A_, B_]);
    expect(clean.removed).toBeGreaterThan(0);
    expect(await noteIds(store)).toEqual([`notion:${A_}`, `notion:${B_}`].sort());
  });

  it("stops at the deadline without removing anything, and says why", async () => {
    const store = createMemoryStore(seedState(new Date("2026-11-29T18:00:00Z")));
    notion({ [A_]: { text: "Home base." } });
    const out = await run(store, [A_], Date.now() - 1);
    expect(out).toMatchObject({ complete: false, removed: 0 });
    expect(out.message).toMatch(/some pages were not read/);
  });

  it("asks for a token or pages before reading anything", async () => {
    vi.doMock("@/lib/integrations/notion", async (orig) => ({ ...(await orig<typeof import("@/lib/integrations/notion")>()), notionConfigured: () => false }));
    const store = createMemoryStore(seedState(new Date("2026-11-29T18:00:00Z")));
    expect((await run(store, [A_])).message).toMatch(/NOTION_TOKEN/);
  });
});

describe("Notion's reach", () => {
  const src = readFileSync(join(__dirname, "..", "lib/integrations/notion.ts"), "utf8");
  it("only reads: no PATCH, DELETE or page writes, and every call goes through safeFetch", () => {
    expect(src).not.toMatch(/PATCH|DELETE|\/pages`?,\s*\{|append/i);
    expect(src).toContain("safeFetchJson");
    expect(src).not.toMatch(/\bfetch\(/);
  });
});
