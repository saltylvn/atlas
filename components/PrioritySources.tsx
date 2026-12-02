import { ALL_IN, EPISODES_SHOWN, rulesSummary, type Episode } from "@/lib/domain/podcast";
import type { NewsItem, Settings } from "@/lib/domain/types";
import { Icon } from "@/components/Icon";
import { CardHeader, Pill, timeAgo } from "@/components/ui";

// Your relied-on sources at the top of News (lib/domain/podcast.ts), in your order: All-In first,
// then Anthropic, AWS, and Google Cloud with Gemini.

const GROUPS: { label: string; sources: string[] }[] = [
  { label: "Anthropic (Claude)", sources: ["Anthropic"] },
  { label: "Amazon AWS", sources: ["AWS"] },
  { label: "Google Cloud and Gemini", sources: ["Google Cloud", "Gemini"] },
];
const PER_GROUP = 3;

export function PrioritySources({ episodes, items, summaries, now }: { episodes: Episode[]; items: NewsItem[]; summaries: Settings["podcastSummaries"]; now: Date }) {
  return (
    <section id="sources" className="card card-pad scroll-mt-20" aria-labelledby="sources-title">
      <CardHeader title="Your sources" icon="news" hint="Your relied-on sources, in your order: the All-In podcast first (a phone notification when a new episode drops), then Anthropic, AWS, and Google Cloud with Gemini." />
      <h2 id="sources-title" className="sr-only">
        Your sources
      </h2>

      <div className="rounded-xl border border-line p-3 md:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-ink-3">1</span>
          <h3 className="h-display min-w-0 flex-1 font-medium">{ALL_IN.title}</h3>
          <a href={ALL_IN.apple} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-brand hover:underline md:min-h-0">
            Apple Podcasts <Icon name="external" size={12} />
          </a>
        </div>
        {episodes.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">The All-In feed could not be read just now. It is tried again at every sync.</p>
        ) : (
          <ol className="mt-2 space-y-3">
            {episodes.slice(0, EPISODES_SHOWN).map((e) => {
              const s = summaries?.[e.guid];
              return (
                <li key={e.guid} className="min-w-0">
                  <a href={e.url || ALL_IN.apple} target="_blank" rel="noopener noreferrer" className="text-sm font-medium break-words hover:underline">
                    {e.title}
                  </a>
                  <p className="mt-0.5 text-xs text-ink-3">{e.publishedAt ? timeAgo(e.publishedAt, now) : ""}</p>
                  <p className="mt-1 text-sm text-ink-2 break-words">
                    {s?.writer === "model" && (
                      <span className="mr-1 align-middle">
                        <Pill color="var(--c-ai)">AI summary</Pill>
                      </span>
                    )}
                    {s?.text ?? rulesSummary(e)}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {GROUPS.map((g, i) => {
          const list = items.filter((n) => g.sources.includes(n.source)).slice(0, PER_GROUP);
          return (
            <div key={g.label} className="min-w-0 rounded-xl border border-line p-3">
              <h3 className="text-sm font-medium">
                <span className="mr-1 font-mono text-xs text-ink-3">{i + 2}</span>
                {g.label}
              </h3>
              {list.length === 0 ? (
                <p className="mt-1 text-xs text-ink-3">Nothing new in the feed right now.</p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {list.map((n) => (
                    <li key={n.id} className="text-sm break-words">
                      <a href={n.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {n.title}
                      </a>
                      <span className="block text-xs text-ink-3">
                        {n.source}
                        {n.publishedAt ? ` · ${timeAgo(n.publishedAt, now)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
