import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Logger, Renderer } from "./context.js";
import { HealthMonitor } from "./health.js";
import { HttpClient, defaultHttpConfig, type HttpConfig } from "./http.js";
import type { Extension, NovelSource } from "./source.js";
import { CORE_API_VERSION, type NovelSummary, type Page, type SourceMeta } from "./types.js";

export interface RegistryOptions {
  http?: Partial<HttpConfig>;
  renderer?: Renderer;
  logger?: Logger;
  /** Per-source user settings, e.g. { novelbin: { baseUrl: "https://novelbin.com" } }. */
  settings?: Record<string, Record<string, string>>;
}

const silent: Logger = { debug() {}, warn() {} };

/**
 * The app talks to this and nothing else. Adding a source = register an Extension;
 * no core code changes.
 */
export class SourceRegistry {
  readonly health = new HealthMonitor();
  private extensions = new Map<string, Extension>();
  private instances = new Map<string, NovelSource>();

  constructor(private readonly opts: RegistryOptions = {}) {}

  register(ext: Extension): this {
    const { id, apiVersion } = ext.meta;
    if (apiVersion !== CORE_API_VERSION) {
      throw new Error(`Extension "${id}" targets API v${apiVersion}, core is v${CORE_API_VERSION}`);
    }
    if (this.extensions.has(id)) throw new Error(`Duplicate source id "${id}"`);
    this.extensions.set(id, ext);
    return this;
  }

  /** Load drop-in extensions: each subfolder of `dir` with an index.js whose default export is an Extension. */
  async loadFromDirectory(dir: string): Promise<{ loaded: string[]; failed: { folder: string; error: string }[] }> {
    const loaded: string[] = [];
    const failed: { folder: string; error: string }[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      try {
        const mod = await import(pathToFileURL(join(dir, entry.name, "index.js")).href);
        this.register(mod.default as Extension);
        loaded.push((mod.default as Extension).meta.id);
      } catch (e) {
        failed.push({ folder: entry.name, error: (e as Error).message });
      }
    }
    return { loaded, failed };
  }

  list(): SourceMeta[] {
    return [...this.extensions.values()].map((e) => e.meta);
  }

  get(id: string): NovelSource {
    let inst = this.instances.get(id);
    if (inst) return inst;
    const ext = this.extensions.get(id);
    if (!ext) throw new Error(`Unknown source "${id}"`);
    const http = new HttpClient(id, {
      ...defaultHttpConfig,
      ...(ext.meta.minIntervalMs ? { minIntervalMs: ext.meta.minIntervalMs } : {}),
      ...this.opts.http,
    });
    inst = ext.create({
      http,
      renderer: this.opts.renderer,
      log: this.opts.logger ?? silent,
      settings: this.opts.settings?.[id] ?? {},
      reportHealth: this.health.report,
    });
    this.instances.set(id, inst);
    return inst;
  }

  /** Search several sources in parallel; one failing source never hides the others. */
  async searchAll(query: string, page = 1, sourceIds = [...this.extensions.keys()]) {
    return Promise.all(
      sourceIds.map(async (id): Promise<{ sourceId: string; result?: Page<NovelSummary>; error?: string }> => {
        try {
          return { sourceId: id, result: await this.get(id).search(query, page) };
        } catch (e) {
          return { sourceId: id, error: (e as Error).message };
        }
      }),
    );
  }
}
