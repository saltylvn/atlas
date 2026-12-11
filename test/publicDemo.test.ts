import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closedInPublicDemo, PUBLIC_DEMO_API } from "@/lib/domain/publicDemoRoutes";

// The public demo (ATLAS_PUBLIC_DEMO): a deploy anyone can open, with no secrets. It must stay
// read-only, keep every machine and sign-in route closed, and never reach an outside service.

const ACTIONS = "app/actions";

/** Every exported async function in app/actions, with the first statement of its body. */
function exportedActions(): { file: string; name: string; first: string }[] {
  const out: { file: string; name: string; first: string }[] = [];
  for (const file of readdirSync(ACTIONS).filter((f) => f.endsWith(".ts") && f !== "_shared.ts")) {
    const src = readFileSync(join(ACTIONS, file), "utf8");
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
    sf.forEachChild((n) => {
      if (!ts.isFunctionDeclaration(n) || !n.body || !n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) return;
      out.push({ file, name: n.name?.text ?? "?", first: n.body.statements[0]?.getText(sf) ?? "" });
    });
  }
  return out;
}

describe("The public demo's server actions", () => {
  it("start with the read-only guard, every one of them", () => {
    const actions = exportedActions();
    expect(actions.length).toBeGreaterThan(100);
    const unguarded = actions.filter((a) => !/^if \(publicDemo\(\)\) return( demoRefusal\(\))?;$/.test(a.first)).map((a) => `${a.file}: ${a.name}`);
    expect(unguarded).toEqual([]);
  });

  describe("when the flag is on", () => {
    beforeEach(() => {
      vi.resetModules();
      vi.stubEnv("ATLAS_PUBLIC_DEMO", "1");
    });
    afterEach(() => vi.unstubAllEnvs());

    it("refuse with a friendly ActionResult and change nothing", async () => {
      vi.doMock("next/cache", () => ({ revalidatePath: () => undefined }));
      const getContext = vi.fn();
      vi.doMock("@/lib/context", () => ({ getContext }));
      const { createTask } = await import("@/app/actions/plan");
      const { saveEligibility } = await import("@/app/actions/apply");
      for (const r of [await createTask(undefined, new FormData()), await saveEligibility({ authorized: "yes", sponsorship: "no", workedHere: "no" })]) {
        expect(r).toEqual({ ok: false, error: expect.stringMatching(/^Demo is read-only/) });
      }
      // Refused before the store is even opened.
      expect(getContext).not.toHaveBeenCalled();
    });

    it("forces demo mode, even with a database configured", async () => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_xxxxxxxxxxxxxxxxxxxx");
      vi.stubEnv("ATLAS_OWNER_EMAIL", "owner@example.com");
      const { mode, publicDemo } = await import("@/lib/env");
      expect(publicDemo()).toBe(true);
      expect(mode()).toBe("demo");
    });

    it("never calls a model, sends a push, opens Supabase or makes an outbound request", async () => {
      vi.stubEnv("GEMINI_API_KEY", "x".repeat(39));
      vi.stubEnv("ANTHROPIC_API_KEY", "x".repeat(40));
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_xxxxxxxxxxxxxxxxxxxx");
      vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_xxxxxxxxxxxxxxxxxxxxxxxx");
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const { activeProvider, structured } = await import("@/lib/ai/model");
      expect(activeProvider()).toBeNull();
      const { z } = await import("zod");
      expect(await structured(z.object({ a: z.string() }), "task", "data")).toEqual({ ok: false, reason: "not_configured" });
      const { pushConfigured } = await import("@/lib/push");
      expect(pushConfigured()).toBe(false);
      const { createServiceClient } = await import("@/lib/supabase/server");
      expect(() => createServiceClient()).toThrow(/off in the public demo/);
      const { safeFetchText } = await import("@/lib/security/safeFetch");
      await expect(safeFetchText("https://news.google.com/rss")).rejects.toThrow(/off in the public demo/);
      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });
});

describe("The public demo's routes", () => {
  it("closes sign-in, two-step, OAuth, setup and every machine route", () => {
    for (const path of ["/login", "/mfa", "/auth/callback", "/oauth/consent", "/.well-known/oauth-protected-resource", "/setup", "/api/mcp", "/api/cron/morning", "/api/cron/sync", "/api/capture", "/api/keepalive", "/api/extension/answers", "/api/extension/ping", "/api/connect/google", "/api/connect/google/callback", "/api/export", "/api/applications.csv", "/api/resumes", "/api/mcp/", "/api/mcp-demo/x"]) {
      expect(closedInPublicDemo(path), path).toBe(true);
    }
  });

  it("keeps the pages, health, the fictional MCP demo and the read-only routes pages call", () => {
    for (const path of ["/", "/career", "/applications", "/growth", "/mission", "/settings", "/connectors", "/privacy", "/loginx", ...PUBLIC_DEMO_API]) {
      expect(closedInPublicDemo(path), path).toBe(false);
    }
  });

  it("is enforced in proxy.ts before anything else", () => {
    const proxy = readFileSync("proxy.ts", "utf8");
    expect(proxy).toContain("closedInPublicDemo(request.nextUrl.pathname)");
    expect(proxy.indexOf("if (publicDemo)")).toBeLessThan(proxy.indexOf("} else if (live)"));
  });
});

describe("The public demo's banner", () => {
  it("is in the root layout, so every page shows it", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain("{publicDemo() && <DemoBanner />}");
    expect(readFileSync("components/client/DemoBanner.tsx", "utf8")).toContain("Demo with fictional data.");
  });
});

describe("The public demo hides the Apply Queue", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("ATLAS_PUBLIC_DEMO", "1");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("renders no Apply Queue card", async () => {
    const { ApprovalQueue } = await import("@/components/ApprovalQueue");
    expect(await ApprovalQueue({ ctx: {} as never })).toBeNull();
  });

  it("marks every link to the queue so the demo's stylesheet hides it", () => {
    const files = ["app/(app)/inbox/page.tsx", "app/(app)/mission/page.tsx", "components/BriefView.tsx", "components/HuntToday.tsx", "components/ReadyCard.tsx", "components/client/CareerActions.tsx"];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      const links = src.match(/<(?:Link|a)\b[^>]*(?:APPROVALS_HREF|\/career#approvals)[^>]*>/g) ?? [];
      for (const l of links) expect(l, f).toContain("data-apply-queue");
    }
    expect(readFileSync("components/ReadyCard.tsx", "utf8")).toContain("<section data-apply-queue");
    expect(readFileSync("app/globals.css", "utf8")).toMatch(/\.public-demo \[data-apply-queue\] \{\s*display: none !important;/);
    expect(readFileSync("app/layout.tsx", "utf8")).toContain('className={publicDemo() ? "public-demo" : undefined}');
  });

  it("leaves apply_queue and job_snapshot out of the MCP tools", async () => {
    const { resetRateLimits } = await import("@/lib/security/rateLimit");
    resetRateLimits();
    const { POST } = await import("@/app/api/mcp-demo/route");
    const { NextRequest } = await import("next/server");
    const res = await POST(
      new NextRequest("http://localhost:3100/api/mcp-demo", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", "x-real-ip": "203.0.113.9" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }),
    );
    expect(res.status).toBe(200);
    const raw = await res.text();
    const json = raw.trimStart().startsWith("{") ? raw : (/^data: (.+)$/m.exec(raw)?.[1] ?? "null");
    const names = (JSON.parse(json) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
    expect(names).not.toContain("apply_queue");
    expect(names).not.toContain("job_snapshot");
    expect(names.length).toBe(10);
  });
});
