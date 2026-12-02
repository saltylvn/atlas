import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createMemoryStore, seedState } from "@/lib/data/memory";
import { isManual, linkedinLink, MANUAL_SOURCE, onlyManual, readManualJob, type ManualJobInput } from "@/lib/domain/manualJob";
import { ALLOWED_HOSTS } from "@/lib/security/safeFetch";

// Jobs you add by hand from LinkedIn (29 Nov 2026): paste only; Atlas never opens LinkedIn.

const DESC = `About the role. We are hiring a Solutions Engineer to partner with our sales team and customers. You will build demos, integrate our REST APIs with customer systems, write Python and SQL, and run technical discovery. Requirements: 2+ years of experience in a customer-facing technical role, strong API and SQL skills, Salesforce experience a plus. This is a full-time role. Benefits include health insurance.`;
const input = (o: Partial<ManualJobInput> = {}): ManualJobInput => ({ title: "Solutions Engineer", company: "Acme AI", location: "", mode: "remote", pay: "$110K/yr - $140K/yr", description: DESC, link: "https://www.linkedin.com/jobs/view/4012345678/?refId=abc&trackingId=xyz", ...o });

describe("Reading a pasted LinkedIn job", () => {
  it("reads it with the Scout's rules and labels it as added by you", () => {
    const r = readManualJob(input(), "2026-11-29");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.posting;
    expect(p).toMatchObject({ title: "Solutions Engineer", company: "Acme AI", mode: "remote", region: "us", payMin: 110_000, payMax: 140_000, yearsMin: 2, sources: [MANUAL_SOURCE], url: "https://www.linkedin.com/jobs/view/4012345678", firstSeen: "2026-11-29" });
    expect(p.skills).toEqual(expect.arrayContaining(["Python", "SQL"]));
    expect(isManual(p) && onlyManual(p)).toBe(true);
    expect(onlyManual({ sources: [MANUAL_SOURCE, "Remote OK"] })).toBe(false);
  });

  it("places a Utah job in Utah and keeps the work mode you chose", () => {
    const r = readManualJob(input({ location: "Salt Lake City, UT", mode: "hybrid" }), "2026-11-29");
    expect(r.ok && [r.posting.region, r.posting.mode]).toEqual(["utah", "hybrid"]);
  });

  it("says why a paste does not count, instead of saving something wrong", () => {
    expect(readManualJob(input({ description: "Too short." }), "2026-11-29")).toMatchObject({ ok: false, why: expect.stringContaining("whole job description") });
    expect(readManualJob(input({ title: "Barista" }), "2026-11-29")).toMatchObject({ ok: false, why: expect.stringContaining("tech job") });
  });

  it("keeps a LinkedIn link only as a plain reference, and never adds LinkedIn to the hosts Atlas may fetch", () => {
    expect(linkedinLink("https://www.linkedin.com/jobs/view/senior-solutions-engineer-at-acme-4012345678?trk=x")).toBe("https://www.linkedin.com/jobs/view/4012345678");
    expect(linkedinLink("https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4012345678")).toBe("https://www.linkedin.com/jobs/view/4012345678");
    expect(linkedinLink("https://evil.example/jobs/view/4012345678")).toBeNull();
    expect(linkedinLink("not a link")).toBeNull();
    expect([...ALLOWED_HOSTS].some((h) => h.includes("linkedin"))).toBe(false);
    expect(readFileSync(join(__dirname, "..", "lib/domain/manualJob.ts"), "utf8")).not.toMatch(/safeFetch|fetch\(/);
  });
});

const store = createMemoryStore(seedState(new Date("2026-11-29T18:00:00Z")));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/context", () => ({ getContext: async () => ({ store, mode: "demo", today: "2026-11-29", settings: { ...store, careerRoleDefs: undefined, careerRoles: ["Solutions Engineer"], timezone: "America/Denver" } }) }));

describe("Saving a pasted job", () => {
  it("previews without saving, then saves into the market data", async () => {
    const { previewManualJob, saveManualJob } = await import("@/app/actions/market");
    const form = () => {
      const f = new FormData();
      for (const [k, v] of Object.entries(input())) f.set(k, v);
      return f;
    };
    const before = (await store.techMarket.since("2026-11-01")).filter(isManual).length;
    const preview = await previewManualJob(null, form());
    expect(preview).toMatchObject({ ok: true, data: { title: "Solutions Engineer", level: expect.any(String), linked: true } });
    expect((await store.techMarket.since("2026-11-01")).filter(isManual).length).toBe(before);
    expect(await saveManualJob(form())).toMatchObject({ ok: true });
    expect((await store.techMarket.since("2026-11-01")).filter(isManual).length).toBe(before + 1);
  });
});
