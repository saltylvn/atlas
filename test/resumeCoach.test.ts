import { describe, expect, it } from "vitest";
import type { CareerMap, CareerPath, Rung } from "@/lib/domain/careerMap";
import { checkCoach, coachSkills, nextOnPath, pathForRole, rulesHeadline, stageOf } from "@/lib/domain/resumeCoach";

// The Resume Coach (29 Nov 2026): rules pick the skills, AI writes headlines and edits, code checks them.

const keywords = [
  { skill: "Python", share: 0.5, onResume: true, haveElsewhere: false },
  { skill: "Salesforce", share: 0.45, onResume: false, haveElsewhere: false },
  { skill: "SQL", share: 0.4, onResume: false, haveElsewhere: true },
  { skill: "APIs", share: 0.35, onResume: true, haveElsewhere: false },
  { skill: "Kafka", share: 0.1, onResume: false, haveElsewhere: false },
];

describe("The skills to list", () => {
  it("lists the most asked skills you have, and the gaps to build first", () => {
    const s = coachSkills({ keywords });
    expect(s.top).toEqual([
      { skill: "Python", share: 0.5, onResume: true },
      { skill: "SQL", share: 0.4, onResume: false },
      { skill: "APIs", share: 0.35, onResume: true },
    ]);
    expect(s.build.map((k) => k.skill)).toEqual(["Salesforce", "Kafka"]);
    expect(rulesHeadline("Solutions Engineer", s)).toBe("Solutions Engineer | Python, SQL, APIs");
    expect(stageOf({})).toBe("early");
  });
});

describe("Checking the coach's notes", () => {
  it("keeps only notes that quote a line on the resume, and plain distinct headlines", () => {
    const resume = "Integration Analyst, Northwind\\nResponsible for onboarding new clients to the platform.\\nBuilt 12 API integrations.";
    const out = checkCoach(
      {
        headlines: ["**Solutions Engineer** | APIs, Python", "Solutions Engineer | APIs, Python", "AI"],
        notes: [
          { quote: "Responsible for onboarding new clients", edit: "Lead with what you built: Onboarded 30 clients by building …" },
          { quote: "Led a team of 10 engineers", edit: "Invented line, must be dropped." },
        ],
      },
      resume,
    );
    expect(out.headlines).toEqual(["Solutions Engineer | APIs, Python"]);
    expect(out.notes.map((n) => n.quote)).toEqual(["Responsible for onboarding new clients"]);
    expect(out.dropped).toBe(3);
  });
});

describe("In step with the Career Map", () => {
  const rung = (level: Rung["level"], skills: string[], newSkills: string[] = []): Rung => ({ level, jobs: 10, payMedian: null, payLow: null, payHigh: null, payN: 0, yearsMedian: null, yearsN: 0, textBase: 10, skills: skills.map((name) => ({ name, n: 5, share: 0.5 })), newSkills: newSkills.map((name) => ({ name, share: 0.4, before: 0.1 })), certs: [], companies: [], remoteShare: 0.5, small: false, fromYears: 0 });
  const path: CareerPath = {
    id: "software:backend",
    type: "software",
    name: "Back end",
    jobs: 40,
    share: 0.4,
    unstated: 0,
    managers: 0,
    payMedian: null,
    payN: 0,
    yours: true,
    rungs: [rung("junior", ["Python", "SQL"]), rung("mid", ["Python", "AWS"], ["AWS", "Kubernetes"]), rung("senior", ["System design"])],
    steps: [{ from: "junior", to: "mid", items: [{ title: "Ship a service to AWS", why: "Mid postings ask for cloud." }], writer: "rules" }],
  };
  it("reads the level your stage targets, and the step into it", () => {
    expect(nextOnPath(path, "early")).toBe("Mid postings ask for AWS, Kubernetes. Ship a service to AWS");
    expect(nextOnPath(path, "entry")).toBe("Junior postings ask for Python, SQL. Ship a service to AWS");
    expect(nextOnPath(path, "senior")).toBe("Senior postings ask for System design");
  });

  it("finds a role's path the way the map groups jobs, or none", () => {
    const map = { week: "2026-11-23", at: "", days: 30, jobs: 40, writer: "rules", types: [{ type: "software", label: "Software", jobs: 40, paths: [path], gov: null }] } as unknown as CareerMap;
    const found = pathForRole({ name: "Software Engineer", titles: ["backend engineer"] }, map);
    expect(found?.id).toBe("software:backend");
    expect(pathForRole({ name: "Software Engineer", titles: [] }, null)).toBeNull();
  });
});
