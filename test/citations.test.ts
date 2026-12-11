import { describe, expect, it } from "vitest";
import { itemProblem, type Fact } from "@/lib/domain/citations";

const FACTS: Fact[] = [
  { id: "a1", text: "You sent 12 applications and 3 replied." },
  { id: "q1", text: "4 jobs you want are not applied to yet." },
];
const byId = new Map(FACTS.map((f) => [f.id, f.text]));

describe("itemProblem", () => {
  it("passes a plain line that cites a fact and states only its numbers", () => {
    expect(itemProblem({ text: "3 of your 12 applications got a reply.", cites: ["a1"] }, byId)).toBe("");
  });
  it("refuses a line that cites nothing that was read", () => {
    expect(itemProblem({ text: "Apply to more jobs this week.", cites: ["zz"] }, byId)).toContain("cites nothing that was read");
  });
  it("refuses a number the cited facts lack", () => {
    expect(itemProblem({ text: "20 applications went unanswered.", cites: ["a1"] }, byId)).toContain("20");
  });
  it("refuses links and markup, and says how to fix it", () => {
    expect(itemProblem({ text: "See https://example.com for the 4 jobs.", cites: ["q1"] }, byId)).toContain("a link");
    expect(itemProblem({ text: "Apply to the **4** jobs.", cites: ["q1"] }, byId)).toContain("markup");
  });
});
