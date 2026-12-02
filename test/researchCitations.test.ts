import { describe, expect, it } from "vitest";
import { itemProblem, keepSound, plainItem, reviewResearch, type Fact, type ResearchOut } from "@/lib/domain/companyResearch";

// The night of 25 Nov 2026: 4 of the Researcher's 5 briefs fell back to rules. 11 of its 13 refused
// drafts were refused for one reason: the model wrote its citation inside the sentence
// ("... database [n1]."), and the markup rule refused the brackets without saying so. It sent
// the same sentence back up to four times and ran out of calls. These are those drafts.

const FACTS: Fact[] = [
  { id: "f1", text: "Level: Level not in title, Solutions and sales engineering" },
  { id: "f2", text: "Skills it names that you have: Python, SQL, AWS" },
  { id: "n1", text: "Headline (2026-11-13): Sayari Uses AI to Deepen Commercial Risk Platform Database" },
  { id: "s1", text: "Search result, supplychaindigital.com: Sayari Uses AI to Deepen Commercial Risk Platform Database." },
];
const byId = new Map(FACTS.map((f) => [f.id, f.text]));
const brief = (about: string): ResearchOut => ({
  about: [{ text: about, cites: ["n1"] }],
  whyThem: [{ text: "It is putting AI into its commercial risk platform [n1].", cites: ["n1"] }],
  yourAngle: [{ text: "Lead with Python, SQL and AWS, which it names (f2).", cites: ["f2"] }],
  questions: [{ text: "How does the team use AI in the risk database today? [n1, s1]", cites: ["n1"] }],
});

describe("A citation written inside the sentence", () => {
  it("is moved to cites, and the sentence is left plain", () => {
    expect(plainItem({ text: "Sayari provides a commercial risk platform database [n1].", cites: ["n1"] }, byId)).toEqual({ text: "Sayari provides a commercial risk platform database.", cites: ["n1"] });
    expect(plainItem({ text: "It names Python and SQL (f2), and AI is in the news [N1; s1].", cites: ["f2"] }, byId)).toEqual({ text: "It names Python and SQL, and AI is in the news.", cites: ["f2", "n1", "s1"] });
    // No marker: the very same object, untouched.
    const plain = { text: "Sayari provides a commercial risk platform database.", cites: ["n1"] };
    expect(plainItem(plain, byId)).toBe(plain);
  });

  it("passes review: last night's refused drafts now stand", () => {
    expect(reviewResearch(brief("Sayari provides a commercial risk platform database [n1]."), FACTS)).toEqual({ pass: true, notes: "" });
    expect(reviewResearch(brief("Sayari uses AI to deepen its commercial risk platform database [n1][s1]."), FACTS).pass).toBe(true);
  });

  it("is never saved: the kept brief has plain sentences and the ids in cites", () => {
    const kept = keepSound(brief("Sayari provides a commercial risk platform database [n1]."), FACTS);
    expect(kept.dropped).toBe(0);
    const lines = [...kept.out.about, ...kept.out.whyThem, ...kept.out.yourAngle, ...kept.out.questions];
    expect(lines.map((l) => l.text).join(" ")).not.toMatch(/[[\]()]/);
    expect(kept.out.questions[0]).toEqual({ text: "How does the team use AI in the risk database today?", cites: ["n1", "s1"] });
  });

  it("does not excuse an id that was never read, or brackets that are not a citation", () => {
    // "n9" was not read: the marker stays, and the line is refused.
    expect(plainItem({ text: "It is growing fast in logistics [n9].", cites: ["n1"] }, byId).text).toContain("[n9]");
    expect(reviewResearch(brief("It is growing fast in logistics [n9]."), FACTS).pass).toBe(false);
    // "(B2)" is part of the sentence, not a fact id.
    expect(plainItem({ text: "It sells a risk platform (B2) to banks.", cites: ["n1"] }, byId).text).toBe("It sells a risk platform (B2) to banks.");
    // Real markup is still refused.
    expect(reviewResearch(brief("Sayari provides a **commercial** risk platform database."), FACTS).pass).toBe(false);
  });

  it("still holds the cleaned sentence to its facts' numbers", () => {
    expect(reviewResearch(brief("Sayari serves 900 banks with its risk platform [n1]."), FACTS).notes).toContain("states 900");
  });
});

describe("A refusal says what to change", () => {
  it("names the character or the link, and where fact ids go", () => {
    const stars = itemProblem({ text: "Sayari provides a **commercial** risk platform.", cites: ["n1"] }, byId);
    expect(stars).toContain('has a link or markup ("*")');
    expect(stars).toContain('put fact ids in "cites" only');
    expect(itemProblem({ text: "See https://example.com for the product.", cites: ["n1"] }, byId)).toContain("has a link or markup (a link)");
    expect(itemProblem({ text: "It is growing fast in logistics [n9].", cites: ["n1"] }, byId)).toContain('("[")');
  });
});
