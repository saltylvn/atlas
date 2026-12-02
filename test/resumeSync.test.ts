import { describe, expect, it } from "vitest";
import {
  decideSync,
  docText,
  figmaRef,
  isMirrorLabel,
  looksLikeResume,
  mirrorBlock,
  mirrorLabel,
  parseMirrorLabel,
  resumeFromFigma,
  syncSummary,
  withoutMirrorLabel,
  emptyReport,
  type FigmaNode,
  type MirrorState,
} from "@/lib/domain/resumeSync";

// A resume frame shaped like the real ones: 687 wide, a sidebar at x 44 to 135, the main
// column from x 233, body text 9.5, entry titles 11, section titles 16, the name 50.
const T = (x: number, y: number, size: number, characters: string, weight = 500, extra: Partial<FigmaNode> = {}): FigmaNode => ({
  type: "TEXT",
  characters,
  style: { fontSize: size, fontWeight: weight },
  absoluteBoundingBox: { x: 1000 + x, y: 2000 + y, width: 100, height: 12 },
  ...extra,
});

function frame(over: { summary?: string; extra?: FigmaNode[] } = {}): FigmaNode {
  return {
    type: "FRAME",
    name: "Sam Rivera - AI Engineer",
    absoluteBoundingBox: { x: 1000, y: 2000, width: 687, height: 1073 },
    children: [
      { type: "FRAME", name: "Header", children: [T(233, 37, 50, "Sam Rivera", 400), T(233, 107, 11, "Summary", 600), T(233, 125, 9.5, over.summary ?? "Builds AI agent systems that are safe to run unattended: supervisor orchestration, human approval gates, evals that gate every build, and tracing on every run.")] },
      {
        type: "FRAME",
        name: "sidebar",
        children: [
          T(44, 237, 16, "Contact", 600),
          T(64, 266, 9.5, "someone@example.com", 600),
          T(64, 286, 9.5, "linkedin.com/in/someone", 600),
          T(64, 306, 9.5, "github.com/someone", 600),
          T(64, 326, 9.5, "Denver, CO", 600),
          T(44, 368, 16, "Skills", 600),
          T(52, 401, 9.5, "AI Agents", 600),
          T(123, 401, 9.5, "Evals", 600),
          T(52, 427, 9.5, "Multi-Agent Orchestration", 600),
          T(44, 681, 16, "Education", 600),
          T(44, 710, 9.5, "Example State University", 600),
          T(44, 726, 9.5, "Bachelor of Science Degree"),
          T(44, 743, 9.5, "Business Information Systems"),
          T(44, 778, 9.5, "Codeschool", 600),
          T(44, 794, 9.5, "Learning Path"),
          T(44, 867, 16, "Certifications", 600),
          T(44, 893, 9.5, "Cloud Practitioner \n(In Progress)"),
          T(44, 923, 9.5, "Security Fundamentals"),
        ],
      },
      {
        type: "FRAME",
        name: "main-content",
        children: [
          T(235, 237, 16, "Experience", 600),
          T(235, 266, 11, "Integration Analyst", 600),
          T(235, 282, 9.5, "Northwind Health  |  2024 – Present"),
          T(235, 302, 11, "•"),
          T(247, 302, 9.5, "Automate record validation with custom rules that stop or correct bad records before they are sent."),
          T(235, 336, 11, "•"),
          T(247, 336, 9.5, "Configure API and file-transfer integrations that move data automatically and securely between client systems."),
          T(235, 449, 16, "Projects", 600),
          T(235, 478, 11, "Atlas | Multi-Agent Chief of Staff for Daily Operations", 600),
          T(235, 493, 9.5, "Next.js, TypeScript, Supabase (Postgres), Vercel"),
          T(235, 513, 11, "•"),
          T(247, 513, 9.5, "Designed and shipped a supervisor agent system: a Chief of Staff routes work to specialist agents and assembles two daily briefs."),
          T(235, 560, 11, "•"),
          T(247, 560, 9.5, "Built an eval suite of labeled cases that gates every build; produced $175K of nothing in particular, at about $0.33 per 1,000 messages."),
          T(247, 600, 9.5, "A hidden draft bullet that must not be read.", 500, { visible: false }),
          { type: "FRAME", name: "hidden-section", visible: false, children: [T(247, 620, 9.5, "Text inside a hidden frame.")] },
          ...(over.extra ?? []),
        ],
      },
    ],
  };
}

describe("figmaRef", () => {
  it("reads the file key and node id from a Figma design link in a row's Notes", () => {
    const notes = "Opens with agent systems. Projects: Atlas. Figma: https://www.figma.com/design/FILE000000000000000000/Tyler-Clark-Resume?node-id=201-2 https://www.figma.com/design/FILE000000000000000000/Tyler-Clark-Resume?node-id=201-2";
    expect(figmaRef(notes)).toEqual({ fileKey: "FILE000000000000000000", nodeId: "201:2" });
    expect(figmaRef("[x](https://figma.com/file/FILE000000000000000000/Name?type=design&node-id=140%3A808)")).toBeNull();
    expect(figmaRef("https://figma.com/file/FILE000000000000000000/Name?type=design&node-id=140:808&t=abc")).toEqual({ fileKey: "FILE000000000000000000", nodeId: "140:808" });
  });

  it("ignores anything that is not a Figma frame link", () => {
    for (const s of ["", "no link here", "https://www.figma.com/design/FILE000000000000000000/Tyler-Clark-Resume", "https://evil.example/figma.com/design/FILE000000000000000000/x?node-id=1-2", "http://www.figma.com/design/FILE000000000000000000/x?node-id=1-2", "https://www.figma.com/design/short/x?node-id=1-2"]) {
      expect(figmaRef(s)).toBeNull();
    }
  });

});

describe("resumeFromFigma", () => {
  const doc = resumeFromFigma(frame())!;
  const text = docText(doc);

  it("reads the sections in reading order: summary, skills, the main column, the sidebar", () => {
    expect(doc.lines.filter((l) => l.kind === "h2").map((l) => l.text)).toEqual(["Summary", "Skills", "Experience", "Projects", "Education", "Certifications"]);
    expect(looksLikeResume(doc)).toBe(true);
  });

  it("tells entry titles, sub-lines and bullets apart by size and indent", () => {
    const at = (t: string) => doc.lines.find((l) => l.text.startsWith(t))!;
    expect(at("Integration Analyst").kind).toBe("h3");
    expect(at("Northwind Health | 2024").kind).toBe("p");
    expect(at("Automate record validation").kind).toBe("li");
    expect(at("Builds AI agent systems").kind).toBe("p");
    expect(doc.lines.some((l) => l.text === "•")).toBe(false);
  });

  it("joins the skill tags, groups education under each school, and flattens line breaks", () => {
    expect(doc.lines).toContainEqual({ kind: "p", text: "AI Agents, Evals, Multi-Agent Orchestration" });
    expect(doc.lines).toContainEqual({ kind: "li", text: "Example State University: Bachelor of Science Degree, Business Information Systems" });
    expect(doc.lines).toContainEqual({ kind: "li", text: "Codeschool: Learning Path" });
    expect(doc.lines).toContainEqual({ kind: "li", text: "Cloud Practitioner (In Progress)" });
  });

  it("leaves out the name, the contact section and anything hidden", () => {
    expect(text).not.toMatch(/Sam Rivera|Contact|example\.com|linkedin|github|Denver/);
    expect(text).not.toMatch(/hidden/i);
  });

  it("drops a contact detail even when it sits outside the Contact section", () => {
    const d = resumeFromFigma(frame({ extra: [T(247, 640, 9.5, "Reach me at someone@example.com or 801-555-0142.")] }))!;
    expect(docText(d)).not.toMatch(/example\.com|555/);
  });

  it("keeps money and percentages as written", () => {
    expect(text).toContain("$175K");
    expect(text).toContain("$0.33 per 1,000 messages");
  });

  it("refuses a frame that is not a whole resume", () => {
    expect(resumeFromFigma({ type: "FRAME", absoluteBoundingBox: { x: 0, y: 0, width: 687, height: 100 }, children: [T(233, 10, 9.5, "Just a note")] })).toBeNull();
    expect(resumeFromFigma({ type: "FRAME", children: [] })).toBeNull();
    // Half a page: a summary and one section, as when a frame is mid-redesign.
    const whole = frame();
    const half = resumeFromFigma({ ...whole, children: [whole.children![0]!, { type: "FRAME", children: whole.children![2]!.children!.slice(0, 7) }] });
    expect(half?.lines.filter((l) => l.kind === "h2").map((l) => l.text)).toEqual(["Summary", "Experience"]);
    expect(looksLikeResume(half)).toBe(false);
    expect(looksLikeResume(null)).toBe(false);
  });
});

/** A block as Notion returns it, from the block Atlas sent. */
describe("the block Atlas owns on a resume page", () => {
  const doc = resumeFromFigma(frame())!;
  const block = mirrorBlock(doc, "2026-11-16") as { type: string; callout: { rich_text: { text: { content: string } }[]; children: Record<string, unknown>[] } };

  it("is one callout holding headings, paragraphs and bullets, under Notion's limits", () => {
    expect(block.type).toBe("callout");
    expect(block.callout.children.length).toBe(doc.lines.length);
    expect(block.callout.children.length).toBeLessThan(100);
    expect(new Set(block.callout.children.map((c) => c.type))).toEqual(new Set(["heading_2", "heading_3", "paragraph", "bulleted_list_item"]));
  });

  it("labels itself, and the label is kept out of the search index", () => {
    const label = mirrorLabel("2026-11-16", "a".repeat(12), "b".repeat(12));
    expect(isMirrorLabel(label)).toBe(true);
    expect(parseMirrorLabel(label)).toEqual({ figmaPrint: "a".repeat(12), bodyPrint: "b".repeat(12) });
    expect(parseMirrorLabel("Resume text, mirrored from Figma by Atlas. Typed by hand.")).toBeNull();
    expect(parseMirrorLabel("Some other callout")).toBeNull();
    expect(withoutMirrorLabel(`${label}\nSummary.\nBuilds things.`)).toBe("Summary.\nBuilds things.");
  });
});

describe("decideSync", () => {
  const state = (figmaPrint: string, bodyAsWritten: string, bodyNow: string): MirrorState => ({ label: { figmaPrint, bodyPrint: bodyAsWritten }, bodyPrint: bodyNow });

  it("writes when there is no container, or one Atlas did not stamp", () => {
    expect(decideSync("f1", null)).toBe("write");
    expect(decideSync("f1", { label: null, bodyPrint: "x" })).toBe("write");
  });

  it("does nothing when neither side changed, and writes when only Figma changed", () => {
    expect(decideSync("f1", state("f1", "b1", "b1"))).toBe("same");
    expect(decideSync("f2", state("f1", "b1", "b1"))).toBe("write");
  });

  it("never overwrites text you edited in Notion", () => {
    expect(decideSync("f1", state("f1", "b1", "edited"))).toBe("kept");
    expect(decideSync("f2", state("f1", "b1", "edited"))).toBe("conflict");
  });
});

describe("syncSummary", () => {
  it("says what happened in one sentence", () => {
    expect(syncSummary(emptyReport())).toBe("Resumes: nothing to sync.");
    expect(syncSummary({ ...emptyReport(), updated: ["AI Engineer"], unchanged: 6, conflicts: ["GTM Engineer"] })).toBe("Resumes: 1 updated from Figma (AI Engineer); 6 unchanged; 1 changed in both Figma and Notion, not overwritten (GTM Engineer).");
  });
});
