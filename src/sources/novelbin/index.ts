import type { CheerioAPI } from "cheerio";
import {
  BaseSource, collectPages, defineExtension, extractParagraphs, parseChapterNumber, parseStatus,
  CORE_API_VERSION,
  type ChapterContent, type ChapterRef, type NovelDetails, type NovelSummary, type Page, type SourceContext, type SourceMeta,
} from "../../core/index.js";

const meta: SourceMeta = {
  id: "novelbin",
  name: "NovelBin",
  lang: "en",
  // NovelBin rotates domains (.com/.me/.net). Users can override via settings.baseUrl.
  baseUrl: "https://novelbin.me",
  apiVersion: CORE_API_VERSION,
  version: 1,
  capabilities: { popular: true },
};

const WATERMARKS = [/novelbin/i, /read (latest|more) chapters? at/i];
const IMG_ATTRS = ["data-src", "data-lazy-src", "src"];

class NovelBin extends BaseSource {
  async search(query: string, page: number) {
    const $ = await this.html(`/search?keyword=${encodeURIComponent(query)}&page=${page}`);
    return this.parseList($, "search");
  }

  async popular(page: number) {
    const $ = await this.html(`/sort/novelbin-popular?page=${page}`);
    return this.parseList($, "popular");
  }

  private parseList($: CheerioAPI, op: string): Page<NovelSummary> {
    const g = this.guard(op);
    // The container is a landmark: if it's gone the layout changed; zero rows alone is just "no results".
    g.find($, null, "result container", [".col-novel-main", ".list-novel", ".list"]);
    const rows = g.find($, null, "result rows", [".list-novel .row", ".list .row", ".novel-list .row"], false);
    const items: NovelSummary[] = [];
    rows.each((_, el) => {
      const row = $(el);
      const a = g.find($, row, "title link", ["h3.novel-title a", ".novel-title a", "h3 a"], false).first();
      const href = a.attr("href");
      const title = (a.attr("title") ?? a.text()).trim();
      if (!href || !title) return;
      items.push({
        sourceId: meta.id,
        url: this.rel(href),
        title,
        coverUrl: g.attr(g.find($, row, "cover", ["img.cover", "img"], false), IMG_ATTRS),
      });
    });
    g.expect(!rows.length || items.length, "result rows", "rows found but none had a title link");
    const hasNextPage = $("ul.pagination li.next:not(.disabled), a[rel=next]").length > 0;
    return { items, hasNextPage };
  }

  async getNovelDetails(novelUrl: string): Promise<NovelDetails> {
    const $ = await this.html(novelUrl);
    const g = this.guard("details");
    const title = g.find($, null, "title", ["h3.title", ".books .title", "h1"]).first().text().trim();
    g.expect(title, "title", "title selector matched an empty element");

    const info = (label: RegExp) =>
      $("ul.info-meta li, ul.info li")
        .filter((_, li) => label.test($(li).find("h3").first().text()))
        .first();

    const author = info(/author/i).find("a").map((_, a) => $(a).text().trim()).get().join(", ") || undefined;
    const genres = info(/genre/i).find("a").map((_, a) => $(a).text().trim()).get();
    const status = parseStatus(info(/status/i).find("a, span").first().text());
    if (!author && !genres.length) g.warn("info list", "no author/genre found in info-meta; layout may have changed");

    const description = g.find($, null, "description", ["div.desc-text", "#tab-description", ".summary"], false)
      .first().text().trim() || undefined;
    const coverUrl =
      g.attr(g.find($, null, "cover", [".book img", ".books img", "img.cover"], false), IMG_ATTRS) ??
      $('meta[property="og:image"]').attr("content");

    return { sourceId: meta.id, url: this.rel(novelUrl), title, author, description, genres, status, coverUrl };
  }

  async getChapterList(novelUrl: string): Promise<ChapterRef[]> {
    // The chapter list is loaded dynamically by the site through an ajax endpoint, keyed by the novel slug.
    const slug = novelUrl.split("?")[0].replace(/\/+$/, "").split("/").pop()!;
    const g = this.guard("chapters");
    let $ = await this.html(`/ajax/chapter-archive?novelId=${encodeURIComponent(slug)}`);
    let links = $("ul.list-chapter li a");
    if (!links.length) {
      // Fallback: server-rendered list on the novel page itself.
      $ = await this.html(novelUrl);
      links = g.find($, null, "chapter links", ["#list-chapter ul.list-chapter li a", "ul.list-chapter li a", ".list-chapter a"]);
    }
    const chapters = links
      .map((_, a): ChapterRef | null => {
        const href = $(a).attr("href");
        const title = ($(a).attr("title") ?? $(a).text()).trim();
        return href && title
          ? { sourceId: meta.id, url: this.rel(href), title, number: parseChapterNumber(title) }
          : null;
      })
      .get()
      .filter(Boolean);
    g.expect(chapters.length, "chapter links", "chapter list container found but no usable links");
    return chapters;
  }

  async getChapterContent(chapterUrl: string): Promise<ChapterContent> {
    const $ = await this.html(chapterUrl);
    const g = this.guard("content");
    const body = g.find($, null, "chapter body", ["#chr-content", "#chapter-content", ".chr-c"]).first();
    const paragraphs = extractParagraphs(body, WATERMARKS);
    g.expect(paragraphs.length, "chapter body", "chapter body is empty after cleaning");
    if (paragraphs.join(" ").length < 200) g.warn("chapter body", "very short chapter text (locked, truncated, or layout change?)");
    const title =
      g.find($, null, "chapter title", [".chr-title", "a.chr-title", "h2", "title"], false).first().attr("title")?.trim() ||
      g.find($, null, "chapter title", [".chr-title", "h2", "title"], false).first().text().trim();
    const next = $("a#next_chap:not(.disabled)").attr("href");
    return { sourceId: meta.id, url: this.rel(chapterUrl), title, paragraphs, nextUrl: next ? this.rel(next) : undefined };
  }
}

export default defineExtension({ meta, create: (ctx: SourceContext) => new NovelBin(meta, ctx) });
