import { test } from "node:test";
import assert from "node:assert/strict";
import { StructureChangedError } from "../src/index.js";
import { fakeRegistry } from "./helpers.js";

const SEARCH = `<div class="col-novel-main"><div class="list list-novel">
 <div class="row"><div class="col-xs-3"><img class="cover" data-src="/img/a.jpg"></div>
  <h3 class="novel-title"><a href="/b/shadow-slave" title="Shadow Slave">Shadow Slave</a></h3></div>
 <div class="row"><h3 class="novel-title"><a href="https://novelbin.me/b/lotm">Lord of Mysteries</a></h3></div>
</div><ul class="pagination"><li class="next"><a>Next</a></li></ul></div>`;

const DETAILS = `<h3 class="title">Shadow Slave</h3><div class="book"><img data-src="/cover.jpg"></div>
<ul class="info-meta"><li><h3>Author:</h3><a>Guiltythree</a></li><li><h3>Genre:</h3><a>Fantasy</a>, <a>Action</a></li>
<li><h3>Status:</h3><a>Ongoing</a></li></ul><div class="desc-text">A story about sleepers.</div>`;

const CHAPTERS = `<ul class="list-chapter"><li><a href="/b/shadow-slave/chapter-1" title="Chapter 1: Nightmare Begins">x</a></li>
<li><a href="/b/shadow-slave/chapter-2" title="Chapter 2: Wicked Opponent">x</a></li></ul>`;

const CONTENT = `<h2><a class="chr-title" title="Chapter 1: Nightmare Begins">Ch1</a></h2><div id="chr-content">
<p>${"Sunny woke up in the dark. ".repeat(10)}</p><p>Read latest chapters at NovelBin.me</p><script>ads()</script><p>Second paragraph.</p></div>
<a id="next_chap" href="/b/shadow-slave/chapter-2">Next</a>`;

test("search parses rows, relative urls, lazy covers, pagination", async () => {
  const { reg } = fakeRegistry({ "/search?": SEARCH });
  const page = await reg.get("novelbin").search("shadow", 1);
  assert.equal(page.items.length, 2);
  assert.equal(page.items[0].url, "/b/shadow-slave");
  assert.equal(page.items[0].coverUrl, "/img/a.jpg");
  assert.equal(page.items[1].url, "/b/lotm");
  assert.equal(page.hasNextPage, true);
  assert.equal(reg.health.status("novelbin"), "ok");
});

test("details, chapters (ajax), content (watermark + ads stripped)", async () => {
  const { reg, calls } = fakeRegistry({
    "/ajax/chapter-archive": CHAPTERS, "/b/shadow-slave/chapter-1": CONTENT, "/b/shadow-slave": DETAILS,
  });
  const s = reg.get("novelbin");
  const d = await s.getNovelDetails("/b/shadow-slave");
  assert.deepEqual([d.author, d.genres, d.status], ["Guiltythree", ["Fantasy", "Action"], "ongoing"]);
  const ch = await s.getChapterList("/b/shadow-slave");
  assert.equal(ch.length, 2);
  assert.equal(ch[1].number, 2);
  assert.ok(calls.some((c) => c.includes("novelId=shadow-slave")));
  const c = await s.getChapterContent("/b/shadow-slave/chapter-1");
  assert.equal(c.paragraphs.length, 2);
  assert.equal(c.nextUrl, "/b/shadow-slave/chapter-2");
});

test("changed layout => StructureChangedError + broken health", async () => {
  const { reg } = fakeRegistry({ "/b/shadow-slave/chapter-1": `<main><section class="reader-v2">text</section></main>` });
  await assert.rejects(() => reg.get("novelbin").getChapterContent("/b/shadow-slave/chapter-1"), StructureChangedError);
  assert.equal(reg.health.status("novelbin"), "broken");
});

test("old selector => still works but reports degraded", async () => {
  const { reg } = fakeRegistry({ "/b/x/chapter-1": `<div id="chapter-content"><p>${"word ".repeat(60)}</p></div>` });
  const c = await reg.get("novelbin").getChapterContent("/b/x/chapter-1");
  assert.equal(c.paragraphs.length, 1);
  assert.equal(reg.health.status("novelbin"), "degraded");
});

test("cloudflare challenge without renderer surfaces BlockedError", async () => {
  const { reg } = fakeRegistry({ "/search?": { __status: 403, body: "<title>Just a moment...</title>" } });
  const out = await reg.searchAll("x", 1, ["novelbin"]);
  assert.match(out[0].error!, /anti-bot/);
});
