import "server-only";
import { childrenOf, rowsOf, pageTitle, blocksToText } from "@/lib/domain/notionNotes";
import { env } from "@/lib/env";
import { HttpError, safeFetchJson } from "@/lib/security/safeFetch";

// Notion, read-only (29 Nov 2026): the notes pages you list on Connectors, for Ask Atlas.
// The token is an internal integration secret in Vercel (NOTION_TOKEN) with only "Read content";
// the integration sees only the pages you share with it. Atlas never writes to Notion: the only
// POST is a data source query, which reads rows.
//
// Every call goes through safeFetch (https, allowlisted host api.notion.com, timeout, size cap).
// The token is never logged, echoed in an error, or sent to the browser. Nothing from Notion's
// error replies is passed on: problems map to fixed text.

const API = "https://api.notion.com/v1";
const VERSION = "2025-09-03";

export type NotionProblem = "not_configured" | "bad_token" | "forbidden" | "not_found" | "bad_request" | "rate_limited" | "unavailable";

export const NOTION_HELP: Record<NotionProblem, string> = {
  not_configured: "Notion is not set up yet: add NOTION_TOKEN in Vercel, then redeploy.",
  bad_token: "Notion rejected the token. Copy the Atlas connection's secret again and update NOTION_TOKEN in Vercel.",
  forbidden: "Notion refused: the Atlas connection needs Read content. In its settings, under Capabilities, tick Read content.",
  not_found: "Atlas can't see that page. In Notion, open it, click ••• > Connections, and add Atlas.",
  bad_request: "Notion rejected the format of Atlas's request. That is a bug in Atlas, not your setup: tell Claude.",
  rate_limited: "Notion is rate-limiting requests. Try again in a minute.",
  unavailable: "Notion could not be reached. Try again in a few minutes.",
};

export class NotionError extends Error {
  constructor(readonly problem: NotionProblem) {
    super(NOTION_HELP[problem]);
  }
}

export const notionConfigured = () => Boolean(env().NOTION_TOKEN);

async function call<T>(path: string, query?: unknown): Promise<T> {
  const token = env().NOTION_TOKEN;
  if (!token) throw new NotionError("not_configured");
  try {
    return await safeFetchJson<T>(`${API}${path}`, {
      method: query === undefined ? "GET" : "POST",
      ...(query === undefined ? {} : { body: JSON.stringify(query) }),
      headers: { authorization: `Bearer ${token}`, "notion-version": VERSION, ...(query === undefined ? {} : { "content-type": "application/json" }) },
      timeoutMs: 8000,
      maxBytes: 2_000_000,
      revalidate: 0,
    });
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status === 401) throw new NotionError("bad_token");
      // 403: the connection lacks a capability. 404: the page is not shared with it (or is gone).
      if (err.status === 403) throw new NotionError("forbidden");
      if (err.status === 404) throw new NotionError("not_found");
      if (err.status === 400) throw new NotionError("bad_request");
      if (err.status === 429) throw new NotionError("rate_limited");
    }
    throw new NotionError("unavailable");
  }
}

const enc = encodeURIComponent;
type ListReply = { results?: unknown; has_more?: unknown; next_cursor?: unknown };
const cursorOf = (r: ListReply) => (r.has_more === true && typeof r.next_cursor === "string" ? r.next_cursor : null);

/** A page's title. Read-only. */
export async function readPageTitle(pageId: string): Promise<string> {
  return pageTitle(await call<unknown>(`/pages/${enc(pageId)}`));
}

/** Every block directly under a page or block, up to 3 pages of 100. Read-only. */
async function listChildren(blockId: string): Promise<unknown[]> {
  const out: unknown[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 3; i++) {
    const reply: ListReply = await call<ListReply>(`/blocks/${enc(blockId)}/children?page_size=100${cursor ? `&start_cursor=${enc(cursor)}` : ""}`);
    if (Array.isArray(reply.results)) out.push(...reply.results);
    cursor = cursorOf(reply);
    if (!cursor) break;
  }
  return out;
}

/**
 * One page read: its text (with one level of columns, toggles and other nested blocks), its
 * sub-pages and its databases. Read-only.
 */
export async function readNotePage(pageId: string): Promise<{ text: string; pages: { id: string; title: string }[]; databases: string[] }> {
  const top = await listChildren(pageId);
  const kids = childrenOf(top);
  const parts = [blocksToText(top)];
  for (const id of kids.nested.slice(0, 12)) {
    const inner = await listChildren(id);
    parts.push(blocksToText(inner));
    const deeper = childrenOf(inner);
    kids.pages.push(...deeper.pages);
    kids.databases.push(...deeper.databases);
  }
  return { text: parts.filter(Boolean).join("\n"), pages: kids.pages, databases: kids.databases };
}

/** The rows of a database (its first data source), up to 100, as pages to read. Read-only. */
export async function readDatabaseRows(databaseId: string): Promise<{ title: string; rows: { id: string; title: string }[] }> {
  const db = await call<{ title?: unknown; data_sources?: { id?: unknown }[] }>(`/databases/${enc(databaseId)}`);
  const title = Array.isArray(db.title) ? db.title.map((t) => (t && typeof t === "object" && typeof (t as { plain_text?: unknown }).plain_text === "string" ? (t as { plain_text: string }).plain_text : "")).join("").trim() : "";
  const source = db.data_sources?.find((d) => typeof d.id === "string")?.id as string | undefined;
  if (!source) return { title, rows: [] };
  const reply = await call<ListReply>(`/data_sources/${enc(source)}/query`, { page_size: 100 });
  return { title, rows: rowsOf(reply.results) };
}
