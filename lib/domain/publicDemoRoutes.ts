// Which paths the public demo (ATLAS_PUBLIC_DEMO) answers. Pure: proxy.ts calls it on every request.
//
// The demo has no owner, so everything that signs someone in, connects an account, takes a
// machine's token or runs on a schedule answers 404. The pages, and the few read-only API routes
// the pages themselves call, stay.

/** API routes the demo keeps: health, the public MCP demo (fictional, rate-limited), and two read-only routes pages call. */
export const PUBLIC_DEMO_API: readonly string[] = ["/api/health", "/api/mcp-demo", "/api/mission/live", "/api/apply/resume"];

/** Page trees with no meaning without an owner: sign-in, two-step, OAuth and its discovery document, setup. */
const CLOSED = ["/login", "/mfa", "/auth", "/oauth", "/.well-known", "/setup"];

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** True when the public demo answers this path with 404. */
export function closedInPublicDemo(path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (under(p, "/api")) return !PUBLIC_DEMO_API.includes(p);
  return CLOSED.some((root) => under(p, root));
}
