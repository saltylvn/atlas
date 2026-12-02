import "server-only";
import { takeAiCall } from "@/lib/ai/budget";
import { structuredWithin } from "@/lib/ai/model";
import { EpisodeSummaryOut, episodeSummaryData, episodeSummaryTask } from "@/lib/ai/prompts";
import { audit } from "@/lib/audit";
import type { Context } from "@/lib/context";
import type { Store } from "@/lib/data/store";
import { ALL_IN, checkSummary, newEpisodes } from "@/lib/domain/podcast";
import { getAllInEpisodes } from "@/lib/integrations/news";
import { sendToAll } from "@/lib/push";

// The All-In watch, at every 2-hour sync (owner's request, 29 Nov 2026): reads the podcast's feed;
// for each new episode, writes a summary (the model's, from the title and chapters, when the AI is on
// and the summary passes the check; the rules' otherwise) and sends one notification to your own
// devices. The first read only notes the newest episode, so nothing old is announced.
//
// Read-only on the feed. The only things sent are notifications to your own phone, and only while
// the kill switch is off.

const SUMMARY_WAIT_MS = 15_000;
const KEEP_SUMMARIES = 12;

export interface PodcastWatchResult {
  checked: number;
  announced: string[];
  note: string;
}

export async function watchAllIn(ctx: Pick<Context, "settings" | "mode">, persist: Store): Promise<PodcastWatchResult> {
  // Live only: demo mode (and the tests that run a sync in it) never reach the network for this.
  if (ctx.mode !== "live") return { checked: 0, announced: [], note: "Runs in live mode only" };
  const episodes = await getAllInEpisodes(10);
  if (episodes.length === 0) return { checked: 0, announced: [], note: "The All-In feed returned no episodes" };
  const settings = await persist.settings.get();
  const fresh = newEpisodes(episodes, settings.allIn?.lastGuid ?? null);
  const now = new Date().toISOString();
  const summaries = { ...(settings.podcastSummaries ?? {}) };

  for (const e of fresh) {
    const gate = await takeAiCall(persist, settings, "podcast-summary");
    if (gate.allowed) {
      const r = await structuredWithin(SUMMARY_WAIT_MS, EpisodeSummaryOut, episodeSummaryTask(ALL_IN.title), episodeSummaryData(e.title, e.chapters));
      const kept = r.ok ? checkSummary(r.value.summary) : null;
      if (kept) summaries[e.guid] = { text: kept, writer: "model", at: now };
    }
    if (settings.outboundEnabled && ctx.mode === "live") {
      await sendToAll(persist, { title: "New All-In episode", body: e.title.slice(0, 140), url: "/news#sources" }).catch(() => undefined);
    }
    await audit(persist, { actor: "system", action: "news.podcast.new", target: "all-in", detail: e.title.slice(0, 200), outcome: "success" });
  }

  // Keep the newest summaries only.
  const trimmed = Object.fromEntries(Object.entries(summaries).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, KEEP_SUMMARIES));
  await persist.settings.update({ allIn: { lastGuid: episodes[0]!.guid, at: now }, podcastSummaries: trimmed });
  const first = !settings.allIn;
  return {
    checked: episodes.length,
    announced: fresh.map((e) => e.title),
    note: first ? `Started watching All-In at "${episodes[0]!.title}"` : fresh.length ? `${fresh.length} new episode${fresh.length === 1 ? "" : "s"} announced` : "No new episode",
  };
}
