import { SourceRegistry, builtinExtensions } from "../src/index.js";

/** Registry wired to a fake network: routes[substring] -> body (string | object) or Response init. */
export function fakeRegistry(routes: Record<string, string | object | { __status: number; body: string }>) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    const u = String(url);
    calls.push(u);
    const key = Object.keys(routes).find((k) => u.includes(k));
    if (!key) return new Response("not found", { status: 404 });
    const r = routes[key] as any;
    if (r && typeof r === "object" && "__status" in r) return new Response(r.body, { status: r.__status });
    return new Response(typeof r === "string" ? r : JSON.stringify(r), { status: 200 });
  }) as typeof fetch;
  const reg = new SourceRegistry({ http: { fetch: fetchImpl, minIntervalMs: 0, retries: 0 } });
  builtinExtensions.forEach((e) => reg.register(e));
  return { reg, calls };
}
