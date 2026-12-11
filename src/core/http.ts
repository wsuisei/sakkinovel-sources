import { BlockedError, HttpError, SourceError } from "./errors.js";

export interface HttpConfig {
  userAgent: string;
  minIntervalMs: number;
  retries: number;
  timeoutMs: number;
  fetch: typeof fetch;
}

export const defaultHttpConfig: HttpConfig = {
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  minIntervalMs: 800,
  retries: 2,
  timeoutMs: 20_000,
  fetch: (...args) => fetch(...args),
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function looksLikeChallenge(res: Response, body: string): boolean {
  if (res.headers.get("cf-mitigated") === "challenge") return true;
  if (res.status !== 403 && res.status !== 503) return false;
  return /just a moment|cf-browser-verification|challenge-platform|attention required/i.test(body);
}

/** Per-source HTTP client: per-host rate limiting, retries with backoff, challenge detection. */
export class HttpClient {
  private nextSlot = new Map<string, number>();

  constructor(private readonly sourceId: string, private readonly cfg: HttpConfig) {}

  private async throttle(url: string) {
    const host = new URL(url).host;
    const now = Date.now();
    const at = Math.max(now, this.nextSlot.get(host) ?? 0);
    this.nextSlot.set(host, at + this.cfg.minIntervalMs);
    if (at > now) await sleep(at - now);
  }

  async text(url: string, init: RequestInit & { referer?: string } = {}): Promise<string> {
    const { referer, ...rest } = init;
    for (let attempt = 0; ; attempt++) {
      await this.throttle(url);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs);
      try {
        const res = await this.cfg.fetch(url, {
          ...rest,
          signal: ctrl.signal,
          headers: {
            "User-Agent": this.cfg.userAgent,
            Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
            ...(referer ? { Referer: referer } : {}),
            ...(rest.headers as Record<string, string> | undefined),
          },
        });
        const body = await res.text();
        if (looksLikeChallenge(res, body)) throw new BlockedError(this.sourceId, url);
        if (res.ok) return body;
        if ((res.status === 429 || res.status >= 500) && attempt < this.cfg.retries) {
          const ra = Number(res.headers.get("retry-after"));
          await sleep(ra > 0 ? ra * 1000 : 500 * 2 ** attempt);
          continue;
        }
        throw new HttpError(this.sourceId, url, res.status);
      } catch (e) {
        if (e instanceof SourceError) throw e;
        if (attempt < this.cfg.retries) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        throw new SourceError(`Network error for ${url}: ${(e as Error).message}`, this.sourceId, { cause: e });
      } finally {
        clearTimeout(timer);
      }
    }
  }

  async json<T = unknown>(url: string, init: RequestInit & { referer?: string } = {}): Promise<T> {
    const body = await this.text(url, { ...init, headers: { Accept: "application/json", ...(init.headers as object) } });
    try {
      return JSON.parse(body) as T;
    } catch {
      throw new SourceError(`Expected JSON from ${url} but got: ${body.slice(0, 80)}`, this.sourceId);
    }
  }
}
