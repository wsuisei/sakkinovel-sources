import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import type { SourceContext } from "./context.js";
import { BlockedError, StructureChangedError } from "./errors.js";
import { StructureGuard } from "./structure.js";
import type {
  ChapterContent,
  ChapterRef,
  NovelDetails,
  NovelSummary,
  Page,
  SelfTestReport,
  SelfTestStep,
  SourceMeta,
} from "./types.js";

/** The only contract the app depends on. */
export interface NovelSource {
  readonly meta: SourceMeta;
  search(query: string, page: number): Promise<Page<NovelSummary>>;
  popular?(page: number): Promise<Page<NovelSummary>>;
  getNovelDetails(novelUrl: string): Promise<NovelDetails>;
  /** Full list, oldest -> newest. Adapters handle their own pagination/ajax loading. */
  getChapterList(novelUrl: string): Promise<ChapterRef[]>;
  getChapterContent(chapterUrl: string): Promise<ChapterContent>;
  /** Live smoke test against the real site; use it to detect structure changes early. */
  selfTest(): Promise<SelfTestReport>;
}

/** What a drop-in extension exports (default export of its index file). */
export interface Extension {
  meta: SourceMeta;
  create(ctx: SourceContext): NovelSource;
}

export const defineExtension = (ext: Extension): Extension => ext;

export abstract class BaseSource implements NovelSource {
  constructor(readonly meta: SourceMeta, protected readonly ctx: SourceContext) {}

  abstract search(query: string, page: number): Promise<Page<NovelSummary>>;
  abstract getNovelDetails(novelUrl: string): Promise<NovelDetails>;
  abstract getChapterList(novelUrl: string): Promise<ChapterRef[]>;
  abstract getChapterContent(chapterUrl: string): Promise<ChapterContent>;

  protected get baseUrl(): string {
    return (this.ctx.settings.baseUrl ?? this.meta.baseUrl).replace(/\/+$/, "");
  }

  protected abs(pathOrUrl: string, base = this.baseUrl): string {
    return new URL(pathOrUrl, base + "/").toString();
  }

  /** Site-relative form (path + query). This is what gets stored in the user's library. */
  protected rel(pathOrUrl: string): string {
    const u = new URL(pathOrUrl, this.baseUrl + "/");
    return u.pathname + u.search;
  }

  protected guard(operation: string): StructureGuard {
    return new StructureGuard(this.meta.id, operation, (i) => this.ctx.reportHealth(i));
  }

  /**
   * Fetch + parse a page. Falls back to the browser renderer when blocked by an
   * anti-bot challenge, or goes straight to it when `dynamic` is set (JS-rendered content).
   */
  protected async html(pathOrUrl: string, opts: { dynamic?: { waitFor?: string } } = {}): Promise<CheerioAPI> {
    const url = this.abs(pathOrUrl);
    if (opts.dynamic && this.ctx.renderer) {
      return cheerio.load(await this.ctx.renderer.render(url, { waitFor: opts.dynamic.waitFor }));
    }
    try {
      return cheerio.load(await this.ctx.http.text(url));
    } catch (e) {
      if (e instanceof BlockedError && this.ctx.renderer) {
        this.ctx.log.warn(`[${this.meta.id}] blocked, retrying with renderer: ${url}`);
        return cheerio.load(await this.ctx.renderer.render(url, { waitFor: opts.dynamic?.waitFor }));
      }
      throw e;
    }
  }

  async selfTest(): Promise<SelfTestReport> {
    const steps: SelfTestStep[] = [];
    const run = async <T>(step: string, fn: () => Promise<T>): Promise<T | undefined> => {
      const t = Date.now();
      try {
        const v = await fn();
        steps.push({ step, ok: true, ms: Date.now() - t });
        return v;
      } catch (e) {
        steps.push({
          step,
          ok: false,
          ms: Date.now() - t,
          error: e instanceof Error ? e.message : String(e),
          structureChanged: e instanceof StructureChangedError,
        });
        return undefined;
      }
    };
    const results = await run("search", () => this.search("the", 1));
    const first = results?.items[0];
    if (first) await run("details", () => this.getNovelDetails(first.url));
    const chapters = first ? await run("chapters", () => this.getChapterList(first.url)) : undefined;
    if (chapters?.length) await run("content", () => this.getChapterContent(chapters[0].url));
    return { sourceId: this.meta.id, ok: steps.length === 4 && steps.every((s) => s.ok), steps };
  }
}
