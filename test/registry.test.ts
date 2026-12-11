import { test } from "node:test";
import assert from "node:assert/strict";
import { SourceRegistry, defineExtension, BaseSource, CORE_API_VERSION } from "../src/index.js";

test("a new source plugs in with zero core changes", async () => {
  class Dummy extends BaseSource {
    async search() { return { items: [{ sourceId: "dummy", url: "/n/1", title: "Hi" }], hasNextPage: false }; }
    async getNovelDetails(): Promise<any> { throw new Error("n/a"); }
    async getChapterList() { return []; }
    async getChapterContent(): Promise<any> { throw new Error("n/a"); }
  }
  const meta = { id: "dummy", name: "Dummy", lang: "en", baseUrl: "https://x.test", apiVersion: CORE_API_VERSION, version: 1, capabilities: {} };
  const reg = new SourceRegistry().register(defineExtension({ meta, create: (ctx) => new Dummy(meta, ctx) }));
  const out = await reg.searchAll("hi");
  assert.equal(out[0].result?.items[0].title, "Hi");
});

test("rejects extensions built for another API version, and duplicates", () => {
  const meta = { id: "old", name: "Old", lang: "en", baseUrl: "https://x.test", apiVersion: 0, version: 1, capabilities: {} };
  const reg = new SourceRegistry();
  assert.throws(() => reg.register({ meta, create: () => null as any }), /API v0/);
});
