import type { Cheerio, CheerioAPI } from "cheerio";
import { StructureChangedError } from "./errors.js";
import type { HealthIssue } from "./types.js";

type El = Cheerio<any>;

/**
 * Structure-change detection lives here so every adapter gets it for free.
 *  - Selector lists: first = current layout, rest = known older/alternate layouts.
 *    Using a fallback reports "degraded" (still works, fix soon).
 *  - A required field with no match reports "broken" and throws StructureChangedError.
 */
export class StructureGuard {
  constructor(
    private readonly sourceId: string,
    private readonly operation: string,
    private readonly report: (i: HealthIssue) => void,
  ) {}

  private issue(level: HealthIssue["level"], field: string, detail: string) {
    this.report({ sourceId: this.sourceId, operation: this.operation, field, level, detail });
  }

  find($: CheerioAPI, root: El | null, field: string, selectors: string[], required = true): El {
    for (let i = 0; i < selectors.length; i++) {
      const found = root ? root.find(selectors[i]) : $(selectors[i]);
      if (found.length) {
        if (i > 0) this.issue("degraded", field, `"${selectors[0]}" matched nothing; used fallback "${selectors[i]}"`);
        return found;
      }
    }
    if (required) this.fail(field, selectors);
    return $([]) as El;
  }

  /** First non-empty attribute from `attrs` of the first match (handles lazy-loaded images). */
  attr(el: El, attrs: string[]): string | undefined {
    const first = el.first();
    for (const a of attrs) {
      const v = first.attr(a)?.trim();
      if (v) return v;
    }
    return undefined;
  }

  /** Walk a JSON object by dotted paths, first path that yields a value wins. */
  json<T = unknown>(obj: unknown, field: string, paths: string[], required = true): T | undefined {
    for (let i = 0; i < paths.length; i++) {
      const v = paths[i].split(".").reduce<any>((o, k) => (o == null ? undefined : o[k]), obj);
      if (v !== undefined && v !== null && v !== "") {
        if (i > 0) this.issue("degraded", field, `"${paths[0]}" missing; used fallback "${paths[i]}"`);
        return v as T;
      }
    }
    if (required) this.fail(field, paths);
    return undefined;
  }

  /** Sanity assertion, e.g. "the chapter body can't be empty". */
  expect(condition: unknown, field: string, detail: string): void {
    if (!condition) {
      this.issue("broken", field, detail);
      throw new StructureChangedError(this.sourceId, this.operation, field, [detail]);
    }
  }

  warn(field: string, detail: string) {
    this.issue("degraded", field, detail);
  }

  private fail(field: string, tried: string[]): never {
    this.issue("broken", field, `none of: ${tried.join(" | ")}`);
    throw new StructureChangedError(this.sourceId, this.operation, field, tried);
  }
}
