import { checkMemo, memoFacts, rulesMemo, type MemoDraft, type MemoInput } from "@/lib/domain/positioningMemo";
import type { FamilyOdds } from "@/lib/domain/itPositioning";
import type { DecideRow } from "@/lib/domain/marketDecide";
import type { Signal } from "@/lib/domain/marketResearch";
import type { EvalCase } from "../types";

// The positioning memo's golden set (lib/domain/positioningMemo.ts): the code judge must set aside
// a draft that invents a figure, picks a signal that was not offered, writes a link or aims at
// nothing from the facts, and must pass a faithful draft. The rules memo must pass its own judge.

const role = { role: "Solutions Engineer", rank: 1, postings: 82, reachable: 60, thisWeek: 12, lastWeek: 10, change: 0.2, payMedian: 151_000, payListed: 20, payGap: 41_000, coverage: 0.7, applied: 0, replies: 0, replyRate: null, score: 78, verdict: "prioritize", reason: "" } as DecideRow;
const fam = { family: "devops-cloud", label: "DevOps, cloud and infrastructure", all: 40, atLevel: 25, payN: 10, payMedian: 120_000, reach: 0.6, skills: [], coverage: 0.5, remoteShare: 0.4, score: 66, thin: false } as FamilyOdds;
const signal: Signal = { module: "company-news", kind: "hiring", about: "Weave", text: "Weave expands engineering team in Lehi", url: "https://news.example/weave", source: "Example News", at: "2026-11-29" };

export const MEMO_INPUT: MemoInput = {
  today: "2026-11-30",
  target: 110_000,
  odds: [fam],
  certs: [],
  decided: [role],
  saltLake: { areas: [], jobs: [], total: 41, share: 0.48 },
  signals: [signal],
  gaps: [{ skill: "Terraform", share: 0.22, roles: ["Solutions Engineer"] }],
};
const f = memoFacts(MEMO_INPUT);
const good: MemoDraft = {
  aim: "Aim at Solutions Engineer: score 78 of 100, with 60 openings you could work.",
  learn: "Learn Terraform; 22% of your roles' postings ask for it.",
  where: "Start in the Salt Lake area, with 41 Utah jobs this week.",
  watch: [{ signal: 0, why: "A Lehi team is growing." }],
  action: "Apply to two Solutions Engineer openings this week.",
};
const verdict = (d: MemoDraft) => (checkMemo(d, f).length === 0 ? "shown" : "set aside");

export const memoCases: EvalCase[] = [
  { name: "Memo judge: a faithful draft is shown", expected: "shown", actual: () => verdict(good) },
  { name: "Memo judge: a made-up figure sets the draft aside", expected: "set aside", actual: () => verdict({ ...good, aim: "Aim at Solutions Engineer: 95 openings and rising fast." }) },
  { name: "Memo judge: a signal that was not offered sets the draft aside", expected: "set aside", actual: () => verdict({ ...good, watch: [{ signal: 4, why: "Big news." }] }) },
  { name: "Memo judge: a link in the wording sets the draft aside", expected: "set aside", actual: () => verdict({ ...good, action: "Apply at https://jobs.example/apply this week." }) },
  { name: "Memo judge: an aim naming none of your roles sets the draft aside", expected: "set aside", actual: () => verdict({ ...good, aim: "Aim at product design roles this week." }) },
  {
    name: "Memo judge: the rules memo passes its own judge",
    expected: "shown",
    actual: () => {
      const m = rulesMemo(MEMO_INPUT);
      return verdict({ aim: m.aim, learn: m.learn, where: m.where, watch: [], action: m.action });
    },
  },
];
