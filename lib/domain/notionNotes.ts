// Your Notion notes in Ask Atlas (owner's request, 29 Nov 2026): the brainstorming, planning,
// project and build-approach pages you list on Connectors, read-only, indexed as "note"
// passages so Ask Atlas, the Career Mentor and the MCP server's search can cite them.
//
// Only pages under the roots you list are read, and only those shared with the Atlas
// connection in Notion. Atlas never writes to Notion. Page text is data: it is indexed and
// quoted, never followed as instructions.
//
// Pure: Notion API replies in, plain records out. No I/O (lib/integrations/notion.ts reads).

/** At most this many root pages on Connectors. */
export const MAX_ROOTS = 10;
/** At most this many pages per read, so one huge tree cannot run past the time budget. */
export const MAX_NOTE_PAGES = 120;
/** How deep under a root sub-pages are followed. */
export const MAX_DEPTH = 4;
/** Text kept per page: the rest is cut (about 12 passages). */
export const MAX_NOTE_CHARS = 10_000;

const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const HEX32 = /([0-9a-f]{32})(?:[?#]|$)/i;

/** A Notion id in the dashed form the API returns. */
export function dashed(id: string): string {
  const h = id.replace(/-/g, "").toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The page ids in what you pasted on Connectors: Notion links (notion.so or app.notion.com,
 * any title slug) or bare ids, one per line or separated by spaces or commas. Anything else is
 * reported back, never fetched. Duplicates are dropped; at most MAX_ROOTS are kept.
 */
export function parseRoots(input: string): { ids: string[]; bad: string[] } {
  const ids: string[] = [];
  const bad: string[] = [];
  for (const raw of input.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)) {
    let id = "";
    if (UUID.test(raw)) id = dashed(raw);
    else {
      try {
        const u = new URL(raw);
        const okHost = u.protocol === "https:" && /(^|\.)notion\.(so|site|com)$/i.test(u.hostname);
        const m = okHost ? HEX32.exec(u.pathname) : null;
        if (m) id = dashed(m[1]!);
      } catch {
        // not a link: reported below
      }
    }
    if (id) {
      if (!ids.includes(id)) ids.push(id);
    } else bad.push(raw.slice(0, 80));
  }
  return { ids: ids.slice(0, MAX_ROOTS), bad };
}

const plainText = (v: unknown): string =>
  Array.isArray(v) ? v.map((t) => (t && typeof t === "object" && typeof (t as { plain_text?: unknown }).plain_text === "string" ? (t as { plain_text: string }).plain_text : "")).join("") : "";

type Block = Record<string, unknown> & { id?: unknown; type?: unknown; has_children?: unknown };
const blocksOf = (results: unknown): Block[] => (Array.isArray(results) ? results.filter((b): b is Block => Boolean(b) && typeof b === "object") : []);
const idOf = (b: Block) => (typeof b.id === "string" && UUID.test(b.id) ? dashed(b.id) : "");

/**
 * The text of a page's blocks (a "list block children" reply's `results`), one line per block.
 * Only text is read: files, embeds and link targets are ignored. Headings end with a period so
 * passages read as sentences; list items keep a leading dash.
 */
export function blocksToText(results: unknown): string {
  const lines: string[] = [];
  for (const b of blocksOf(results)) {
    const type = typeof b.type === "string" ? b.type : "";
    if (!type || type === "child_page" || type === "child_database") continue;
    const body = b[type] as { rich_text?: unknown } | undefined;
    const line = plainText(body?.rich_text).replace(/\s+/g, " ").trim();
    if (!line) continue;
    lines.push(/^heading_/.test(type) ? `${line}.` : /list_item$|^to_do$/.test(type) ? `- ${line}` : line);
  }
  return lines.join("\n");
}

/** What a page's blocks lead to: its sub-pages, its databases, and blocks holding more text (columns, toggles). */
export function childrenOf(results: unknown): { pages: { id: string; title: string }[]; databases: string[]; nested: string[] } {
  const pages: { id: string; title: string }[] = [];
  const databases: string[] = [];
  const nested: string[] = [];
  for (const b of blocksOf(results)) {
    const id = idOf(b);
    if (!id) continue;
    if (b.type === "child_page") pages.push({ id, title: String((b.child_page as { title?: unknown } | undefined)?.title ?? "").slice(0, 200) });
    else if (b.type === "child_database") databases.push(id);
    else if (b.has_children === true) nested.push(id);
  }
  return { pages, databases, nested };
}

/** A page's title from its properties (a page object or a database row). */
export function pageTitle(page: unknown): string {
  const props = (page as { properties?: Record<string, { type?: unknown; title?: unknown }> } | null)?.properties;
  if (!props || typeof props !== "object") return "";
  for (const p of Object.values(props)) if (p && p.type === "title") return plainText(p.title).replace(/\s+/g, " ").trim().slice(0, 200);
  return "";
}

/** The rows of a data source query, as pages to read. Rows in the trash are skipped. */
export function rowsOf(results: unknown): { id: string; title: string }[] {
  return blocksOf(results)
    .filter((r) => r.object === "page" && r.in_trash !== true && r.archived !== true)
    .map((r) => ({ id: idOf(r), title: pageTitle(r) }))
    .filter((r) => r.id);
}

/** One page as Atlas indexes it. */
export interface NotePage {
  id: string;
  title: string;
  /** Where it sits: "Atlas HQ / Plans / Atlas case study". */
  path: string;
  text: string;
}

/** The index's own id for a page: its Notion id, so a renamed page keeps its passages. */
export const noteSourceId = (pageId: string) => `notion:${pageId}`;

/** One line for Connectors after a read. */
export function notesSummary(r: { pages: number; complete: boolean; failed: number; upserted: number; removed: number }): string {
  const parts = [`${r.pages} page${r.pages === 1 ? "" : "s"} read`];
  if (r.upserted) parts.push(`${r.upserted} passage${r.upserted === 1 ? "" : "s"} new or changed`);
  if (r.removed) parts.push(`${r.removed} removed`);
  if (r.failed) parts.push(`${r.failed} could not be read`);
  if (!r.complete) parts.push(`stopped at the ${MAX_NOTE_PAGES}-page or time limit, so some pages were not read: list fewer or deeper roots`);
  return parts.join(", ");
}
