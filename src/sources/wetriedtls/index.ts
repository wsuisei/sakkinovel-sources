import {
  BaseSource, collectPages, defineExtension, extractParagraphs, htmlToText, parseChapterNumber, parseStatus,
  CORE_API_VERSION, ContentLockedError,
  type ChapterContent, type ChapterRef, type NovelDetails, type NovelSummary, type Page, type SourceContext, type SourceMeta,
} from "../../core/index.js";
import * as cheerio from "cheerio";

const meta: SourceMeta = {
  id: "wetriedtls",
  name: "WeTriedTLS",
  lang: "en",
  baseUrl: "https://wetriedtls.com",
  apiVersion: CORE_API_VERSION,
  version: 1,
  capabilities: { popular: true, dynamicContent: true },
};

/**
 * This site is a JS-rendered frontend over a JSON API, so this adapter talks to the API directly
 * instead of scraping HTML (faster and far less fragile). Override with settings.apiUrl if it moves.
 */
class WeTriedTLS extends BaseSource {
  private idBySlug = new Map<string, number>();

  private get api(): string {
    return (this.ctx.settings.apiUrl ?? "https://api.wetriedtls.com").replace(/\/+$/, "");
  }

  private slugOf(url: string): string {
    return url.split("?")[0].replace(/\/+$/, "").split("/")[2] ?? "";
  }

  private cover(raw?: string): string | undefined {
    if (!raw) return undefined;
    return raw.startsWith("http") ? raw : `${this.api}/${raw.replace(/^\/+/, "")}`;
  }

  private async list(op: string, q: string, page: number, order: string): Promise<Page<NovelSummary>> {
    const g = this.guard(op);
    const url =
      `${this.api}/query?page=${page}&perPage=20&series_type=Novel&query_string=${encodeURIComponent(q)}` +
      `&orderBy=${order}&order=desc`;
    const res = await this.ctx.http.json<any>(url, { referer: this.baseUrl });
    const data = g.json<any[]>(res, "result list", ["data"]) ?? [];
    const items = data.map((n): NovelSummary => ({
      sourceId: meta.id,
      url: `/series/${n.series_slug}`,
      title: String(n.title ?? "").trim(),
      coverUrl: this.cover(n.thumbnail),
    })).filter((n) => n.title && !n.url.endsWith("undefined"));
    g.expect(!data.length || items.length, "result list", "entries found but none had series_slug/title");
    const last = g.json<number>(res, "last page", ["meta.last_page"], false);
    const cur = g.json<number>(res, "current page", ["meta.current_page"], false) ?? page;
    return { items, hasNextPage: last !== undefined && cur < last };
  }

  search(query: string, page: number) {
    return this.list("search", query, page, "total_views");
  }

  popular(page: number) {
    return this.list("popular", "", page, "total_views");
  }

  async getNovelDetails(novelUrl: string): Promise<NovelDetails> {
    const g = this.guard("details");
    const slug = this.slugOf(novelUrl);
    const s = await this.ctx.http.json<any>(`${this.api}/series/${slug}`, { referer: this.baseUrl });
    const title = g.json<string>(s, "title", ["title"])!;
    const id = g.json<number>(s, "series id", ["id"])!;
    this.idBySlug.set(slug, id);
    const desc = g.json<string>(s, "description", ["description"], false);
    return {
      sourceId: meta.id,
      url: `/series/${slug}`,
      title: title.trim(),
      author: g.json<string>(s, "author", ["author"], false)?.trim(),
      description: desc ? htmlToText(desc) : undefined,
      genres: (g.json<any[]>(s, "tags", ["tags"], false) ?? []).map((t) => String(t.name ?? t)).filter(Boolean),
      status: parseStatus(g.json<string>(s, "status", ["status"], false)),
      coverUrl: this.cover(g.json<string>(s, "cover", ["thumbnail"], false)),
    };
  }

  async getChapterList(novelUrl: string): Promise<ChapterRef[]> {
    const g = this.guard("chapters");
    const slug = this.slugOf(novelUrl);
    let id = this.idBySlug.get(slug);
    if (!id) {
      await this.getNovelDetails(novelUrl);
      id = this.idBySlug.get(slug)!;
    }
    // Paginated JSON: collectPages walks every page for us.
    const raw = await collectPages(
      async (page) => {
        const res = await this.ctx.http.json<any>(
          `${this.api}/chapter/query?page=${page}&perPage=100&series_id=${id}`,
          { referer: this.baseUrl },
        );
        const data = g.json<any[]>(res, "chapter list", ["data"]) ?? [];
        const last = g.json<number>(res, "last page", ["meta.last_page"], false) ?? page;
        return { items: data, hasNextPage: page < last };
      },
      { key: (c) => String(c.chapter_slug) },
    );
    const chapters = raw
      .map((c): ChapterRef => ({
        sourceId: meta.id,
        url: `/series/${slug}/${c.chapter_slug}`,
        title: String(c.chapter_name ?? c.chapter_title ?? c.chapter_slug).trim(),
        number: parseChapterNumber(String(c.chapter_name ?? "")) ?? (typeof c.index === "number" ? c.index : undefined),
        uploadedAt: c.created_at,
      }))
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
    g.expect(chapters.length, "chapter list", "series exists but returned zero chapters");
    return chapters;
  }

  async getChapterContent(chapterUrl: string): Promise<ChapterContent> {
    const g = this.guard("content");
    const [, , slug, chapterSlug] = chapterUrl.split("?")[0].split("/");
    const res = await this.ctx.http.json<any>(`${this.api}/chapter/${slug}/${chapterSlug}`, { referer: this.baseUrl });
    const html = g.json<string>(res, "chapter html", ["chapter.chapter_content", "data.chapter_content", "chapter_content"], false);
    if (!html) {
      const price = g.json<number>(res, "price", ["chapter.price", "data.price"], false);
      if (price && price > 0) throw new ContentLockedError(`Chapter is paid/locked: ${chapterUrl}`, meta.id);
      g.expect(false, "chapter html", "no chapter_content in API response");
    }
    const paragraphs = extractParagraphs(cheerio.load(`<div>${html!}</div>`)("div"));
    g.expect(paragraphs.length, "chapter html", "chapter_content was empty after cleaning");
    return {
      sourceId: meta.id,
      url: chapterUrl,
      title: g.json<string>(res, "chapter title", ["chapter.chapter_name", "data.chapter_name"], false) ?? chapterSlug,
      paragraphs,
    };
  }
}

export default defineExtension({ meta, create: (ctx: SourceContext) => new WeTriedTLS(meta, ctx) });
