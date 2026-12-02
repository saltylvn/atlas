import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chaptersOf, checkSummary, newEpisodes, rulesSummary, type Episode } from "@/lib/domain/podcast";
import { FEEDS } from "@/lib/integrations/news";
import { parseEpisodes } from "@/lib/integrations/rss";
import { ALLOWED_HOSTS } from "@/lib/security/safeFetch";

// Your relied-on news sources (29 Nov 2026): All-In first, then Anthropic, AWS, Google Cloud and Gemini.

const feed = readFileSync(join(__dirname, "fixtures/all-in-feed.xml"), "utf8");
const ep = (guid: string): Episode => ({ guid, title: guid, url: "", publishedAt: null, chapters: [] });

describe("The All-In feed", () => {
  it("reads the latest episodes, newest first, with the chapters from their show notes (real feed, trimmed)", () => {
    const eps = parseEpisodes(feed, 10);
    expect(eps).toHaveLength(3);
    expect(eps[0]!.publishedAt! >= eps[1]!.publishedAt!).toBe(true);
    expect(eps[0]!.guid).toMatch(/^[0-9a-f-]{20,}$/);
    expect(eps[0]!.url).toMatch(/^https:\/\/allinchamathjason\.libsyn\.com\//);
    expect(eps[0]!.chapters.length).toBeGreaterThan(2);
    expect(eps[0]!.chapters.every((c) => !/^\(?\d/.test(c))).toBe(true);
    expect(rulesSummary(eps[0]!)).toMatch(/^Covers: /);
  });

  it("finds chapters in the common shapes, skipping links and intros in the summary", () => {
    const html = "<p>(0:00) Bestie intro</p><p>(1:38) Are the Outages Cyberattacks?</p><p>1:02:10 - Markets tank</p><p>(5:00) https://example.com/x</p><p>Follow the besties</p>";
    expect(chaptersOf(html)).toEqual(["Bestie intro", "Are the Outages Cyberattacks?", "Markets tank"]);
    expect(rulesSummary({ chapters: chaptersOf(html) })).toBe("Covers: Are the Outages Cyberattacks?; Markets tank.");
  });
});

describe("Announcing new episodes", () => {
  const eps = [ep("new2"), ep("new1"), ep("seen"), ep("old")];
  it("announces only what is newer than the last one you were told about, two at most", () => {
    expect(newEpisodes(eps, "seen").map((e) => e.guid)).toEqual(["new2", "new1"]);
    expect(newEpisodes(eps, "new2")).toEqual([]);
    expect(newEpisodes([ep("a"), ep("b"), ep("c"), ep("seen")], "seen")).toHaveLength(2);
  });
  it("announces nothing on the first read, and only the newest when the last one left the feed", () => {
    expect(newEpisodes(eps, null)).toEqual([]);
    expect(newEpisodes(eps, "gone").map((e) => e.guid)).toEqual(["new2"]);
  });
  it("keeps a model's summary only when it is plain and sensible", () => {
    expect(checkSummary("The besties cover the CrowdStrike outage, how AI lets small groups attack like nation states, and patching debt.")).toBeTruthy();
    expect(checkSummary("Too short.")).toBeNull();
    expect(checkSummary("Read more at https://example.com about this episode and what the hosts discussed in detail today.")).toBeNull();
  });
});

describe("Your sources", () => {
  it("are read from their official feeds, on the allowlist", () => {
    const src = (name: string) => FEEDS.find((f) => f.source === name);
    expect(src("AWS")?.url).toBe("https://aws.amazon.com/blogs/aws/feed/");
    expect(src("Google Cloud")?.url).toBe("https://cloudblog.withgoogle.com/rss/");
    expect(src("Gemini")?.url).toBe("https://blog.google/products/gemini/rss/");
    expect(src("Anthropic")).toBeTruthy();
    for (const host of ["rss.libsyn.com", "aws.amazon.com", "cloudblog.withgoogle.com", "blog.google"]) expect(ALLOWED_HOSTS).toContain(host);
  });
});
