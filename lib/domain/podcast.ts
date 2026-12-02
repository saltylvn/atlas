// Your relied-on sources on News (owner's choice, 29 Nov 2026), in priority order:
//   1. All-In with Chamath, Jason, Sacks & Friedberg (the podcast): every new episode, a summary,
//      and a phone notification when one drops
//   2. Anthropic (Claude)   3. Amazon AWS   4. Google Cloud and Gemini
//
// An episode's summary comes from its own show notes: the chapters the show lists ("(16:41)
// Bull/bear case for Anthropic"), by rules; an AI summary of the same notes may replace it, checked
// and labeled. Show notes are data, never instructions. Nothing is transcribed or downloaded.
//
// Pure: parsed feed records in, episodes out. No I/O.

export const ALL_IN = {
  name: "All-In",
  title: "All-In with Chamath, Jason, Sacks & Friedberg",
  /** The official feed behind the Apple Podcasts listing (id 1502871393). */
  feed: "https://rss.libsyn.com/shows/254861/destinations/1928300.xml",
  apple: "https://podcasts.apple.com/us/podcast/all-in-with-chamath-jason-sacks-friedberg/id1502871393",
} as const;

/** Your sources in priority order, for the top of News. */
export const PRIORITY_SOURCES = ["All-In", "Anthropic", "AWS", "Google Cloud", "Gemini"] as const;
export const EPISODES_SHOWN = 3;
/** At most this many new episodes are announced at once (a long gap never floods your phone). */
export const MAX_NEW = 2;

export interface Episode {
  guid: string;
  title: string;
  url: string;
  publishedAt: string | null;
  chapters: string[];
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");

/** Plain text of show notes: tags become line breaks, entities are decoded. */
export function notesText(html: string): string {
  return decode(decode(html).replace(/<\/(p|li|div)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** The chapters the show lists, "(h:mm:ss) Title" or "(mm:ss) Title", in order, without the times. */
export function chaptersOf(html: string): string[] {
  const out: string[] = [];
  for (const line of notesText(html).split("\n")) {
    const m = /^\(?\s*\d{1,2}:\d{2}(?::\d{2})?\s*\)?\s*[-–—:]?\s*(.+)$/.exec(line);
    const title = m?.[1]?.trim();
    if (title && title.length >= 4 && title.length <= 160 && !/^https?:/i.test(title)) out.push(title);
  }
  return out.slice(0, 20);
}

/** The rules' summary: what the episode covers, from its first chapters (intros and plugs skipped). */
export function rulesSummary(e: Pick<Episode, "chapters">): string {
  const topics = e.chapters.filter((c) => !/^(intro|bestie intro|welcome|show (open|intro)|outro|sponsor|ad break)/i.test(c)).slice(0, 6);
  return topics.length ? `Covers: ${topics.join("; ")}.` : "No chapter list in the show notes; open the episode for details.";
}

/**
 * The episodes newer than the last one you were told about, newest first, at most MAX_NEW. With no
 * last episode yet (the first read), none: the current one becomes the starting point, unannounced.
 */
export function newEpisodes(episodes: readonly Episode[], lastGuid: string | null): Episode[] {
  if (!lastGuid) return [];
  const i = episodes.findIndex((e) => e.guid === lastGuid);
  // The last one fell off the feed: announce only the newest, rather than guessing.
  return (i === -1 ? episodes.slice(0, 1) : episodes.slice(0, i)).slice(0, MAX_NEW);
}

/** A model's summary is kept only when it is plain text of a sensible length that names no link. */
export function checkSummary(text: string): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length >= 60 && t.length <= 700 && !/https?:|www\.|[<>*#`[\]]/.test(t) ? t : null;
}
