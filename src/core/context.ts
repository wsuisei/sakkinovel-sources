import type { HttpClient } from "./http.js";
import type { HealthIssue } from "./types.js";

export interface Logger {
  debug(msg: string): void;
  warn(msg: string): void;
}

/** Renders a page in a real browser for JS-driven content or anti-bot pages. Optional. */
export interface Renderer {
  render(url: string, opts?: { waitFor?: string; timeoutMs?: number }): Promise<string>;
}

/** Everything an extension is allowed to use. Extensions never import app internals. */
export interface SourceContext {
  http: HttpClient;
  renderer?: Renderer;
  log: Logger;
  /** User-level overrides, e.g. { baseUrl: "https://novelbin.com" }. */
  settings: Record<string, string>;
  reportHealth(issue: HealthIssue): void;
}
