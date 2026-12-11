import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeRegistry } from "./helpers.js";

test("api search + details + paginated chapters + content", async () => {
  const { reg } = fakeRegistry({
    "series_type=Novel": { data: [{ title: "Some Novel", series_slug: "some-novel", thumbnail: "storage/t.jpg" }], meta: { current_page: 1, last_page: 2 } },
    "/series/some-novel": { id: 7, title: "Some Novel", author: "A. Writer", status: "Ongoing", description: "<p>Hello</p><p>World</p>", tags: [{ name: "Romance" }] },
    "page=1&perPage=100&series_id=7": { data: [{ chapter_slug: "chapter-2", chapter_name: "Chapter 2" }, { chapter_slug: "chapter-1", chapter_name: "Chapter 1" }], meta: { last_page: 1 } },
    "/chapter/some-novel/chapter-1": { chapter: { chapter_name: "Chapter 1", chapter_content: "<p>One.</p><p>Two.</p>" } },
  });
  const s = reg.get("wetriedtls");
  const r = await s.search("some", 1);
  assert.equal(r.items[0].url, "/series/some-novel");
  assert.equal(r.items[0].coverUrl, "https://api.wetriedtls.com/storage/t.jpg");
  assert.equal(r.hasNextPage, true);
  const d = await s.getNovelDetails("/series/some-novel");
  assert.deepEqual([d.author, d.genres, d.status, d.description], ["A. Writer", ["Romance"], "ongoing", "Hello\nWorld"]);
  const ch = await s.getChapterList("/series/some-novel");
  assert.deepEqual(ch.map((c) => c.number), [1, 2]);
  const c = await s.getChapterContent("/series/some-novel/chapter-1");
  assert.deepEqual(c.paragraphs, ["One.", "Two."]);
});
