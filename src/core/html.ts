import * as cheerio from "cheerio";
import type { Cheerio } from "cheerio";
import type { NovelStatus } from "./types.js";

type El = Cheerio<any>;

const NOISE = "script, style, iframe, noscript, ins, .ads, .adsbygoogle, [id^='div-gpt-ad']";

/** Turn a chapter body element into clean paragraphs. `drop` removes watermark/ad lines. */
export function extractParagraphs(body: El, drop: RegExp[] = []): string[] {
  const clone = body.clone();
  clone.find(NOISE).remove();
  let lines: string[] = [];
  clone.find("p").each((_, p) => {
    lines.push(cheerio.load("<div></div>")(p).text());
  });
  if (!lines.length) {
    // Some sites use <br> instead of <p>.
    const html = (clone.html() ?? "").replace(/<br\s*\/?>/gi, "\n");
    lines = cheerio.load(`<div>${html}</div>`)("div").text().split("\n");
  }
  return lines
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && !drop.some((re) => re.test(l)));
}

export function htmlToText(html: string): string {
  const $ = cheerio.load(`<div>${html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n")}</div>`);
  return $("div").text().replace(/\n{3,}/g, "\n\n").trim();
}

export function parseStatus(raw?: string): NovelStatus {
  const s = (raw ?? "").toLowerCase();
  if (/complete|finished|ended/.test(s)) return "completed";
  if (/hiatus|paused/.test(s)) return "hiatus";
  if (/ongoing|updating|publishing/.test(s)) return "ongoing";
  return "unknown";
}

export function parseChapterNumber(title: string): number | undefined {
  const m = title.match(/(?:chapter|ch\.?|ep(?:isode)?\.?)\s*(\d+(?:\.\d+)?)/i);
  return m ? Number(m[1]) : undefined;
}
