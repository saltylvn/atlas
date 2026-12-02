import "server-only";
import type { Store } from "@/lib/data/store";
import { planIndex, toChunks, toDocuments } from "@/lib/domain/knowledge";
import { MAX_DEPTH, MAX_NOTE_CHARS, MAX_NOTE_PAGES, notesSummary, type NotePage } from "@/lib/domain/notionNotes";
import type { NotionNotes } from "@/lib/domain/types";
import { NotionError, notionConfigured, readDatabaseRows, readNotePage, readPageTitle } from "@/lib/integrations/notion";
import { embedWaiting } from "./indexer";

// Reads the Notion pages you listed on Connectors and stores them as "note" passages for Ask
// Atlas. Read-only in Notion. Every listed page is read again each time (finding new sub-pages
// means reading their parent anyway, and Notion's API is free); only passages whose text changed
// are stored and embedded again, so the free embedding quota is spent on edits only.
//
// A read that stops early (time or page limit) adds and updates what it read but removes
// nothing, so a slow night never empties your notes.

export interface NotesRead {
  ok: boolean;
  pages: number;
  failed: number;
  complete: boolean;
  upserted: number;
  removed: number;
  embedded: number;
  message: string;
}

export async function readNotionNotes(store: Store, notes: NotionNotes, opts: { deadline: number; timeZone: string; embedBudget?: number }): Promise<NotesRead> {
  const empty = { pages: 0, failed: 0, complete: false, upserted: 0, removed: 0, embedded: 0 };
  if (!notionConfigured()) return { ok: false, ...empty, message: "Notion is not set up yet: add NOTION_TOKEN in Vercel, then redeploy." };
  if (notes.roots.length === 0) return { ok: false, ...empty, message: "No pages listed yet. Paste the Notion pages to read on Connectors." };

  const read: NotePage[] = [];
  const seen = new Set<string>();
  let failed = 0;
  let firstProblem: NotionError | null = null;
  let complete = true;
  // Breadth first from each root, so the top of every tree is read before any deep corner.
  const queue: { id: string; title: string; path: string; depth: number }[] = [];
  for (const id of notes.roots) {
    try {
      const title = (await readPageTitle(id)) || "Untitled";
      queue.push({ id, title, path: title, depth: 0 });
    } catch (err) {
      failed++;
      if (err instanceof NotionError) firstProblem ??= err;
    }
  }
  while (queue.length) {
    if (read.length + failed >= MAX_NOTE_PAGES || Date.now() > opts.deadline) {
      complete = false;
      break;
    }
    const next = queue.shift()!;
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    try {
      const page = await readNotePage(next.id);
      read.push({ id: next.id, title: next.title, path: next.path, text: page.text.slice(0, MAX_NOTE_CHARS) });
      if (next.depth >= MAX_DEPTH) continue;
      for (const p of page.pages) queue.push({ id: p.id, title: p.title || "Untitled", path: `${next.path} / ${p.title || "Untitled"}`, depth: next.depth + 1 });
      for (const dbId of page.databases.slice(0, 6)) {
        const db = await readDatabaseRows(dbId);
        const dbPath = `${next.path} / ${db.title || "Database"}`;
        for (const row of db.rows) queue.push({ id: row.id, title: row.title || "Untitled", path: `${dbPath} / ${row.title || "Untitled"}`, depth: next.depth + 1 });
      }
    } catch (err) {
      failed++;
      if (err instanceof NotionError) {
        firstProblem ??= err;
        // A bad token or missing capability fails every call: stop instead of trying each page.
        if (err.problem === "bad_token" || err.problem === "forbidden" || err.problem === "not_configured") {
          complete = false;
          break;
        }
      }
    }
  }

  // Failed pages keep whatever was indexed before: removal only happens after a clean, full read.
  const chunks = toChunks(toDocuments({ notes: read }, opts.timeZone));
  const plan = planIndex(await store.knowledge.manifest(), chunks, new Set(["note"]));
  const remove = complete && failed === 0 ? plan.remove : [];
  if (plan.upsert.length) await store.knowledge.upsert(plan.upsert);
  if (remove.length) await store.knowledge.remove(remove);
  const { embedded } = await embedWaiting(store, { budget: opts.embedBudget ?? 48, deadline: opts.deadline }).catch(() => ({ embedded: 0 }));

  const counts = { pages: read.length, failed, complete, upserted: plan.upsert.length, removed: remove.length };
  const ok = read.length > 0 || failed === 0;
  const message = read.length === 0 && firstProblem ? firstProblem.message : `${notesSummary(counts)}${firstProblem && read.length ? `. ${firstProblem.message}` : ""}`;
  return { ok, ...counts, embedded, message: message.slice(0, 300) };
}
