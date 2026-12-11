import type { Page } from "./types.js";

/** Walks a paginated endpoint until it runs out (or maxPages), de-duplicating by key. */
export async function collectPages<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  opts: { start?: number; maxPages?: number; key?: (item: T) => string } = {},
): Promise<T[]> {
  const { start = 1, maxPages = 200, key } = opts;
  const out: T[] = [];
  const seen = new Set<string>();
  for (let p = start; p < start + maxPages; p++) {
    const { items, hasNextPage } = await fetchPage(p);
    let added = 0;
    for (const it of items) {
      if (key) {
        const k = key(it);
        if (seen.has(k)) continue;
        seen.add(k);
      }
      out.push(it);
      added++;
    }
    // Stop if the site ignores `page` and keeps returning the same items.
    if (!hasNextPage || items.length === 0 || (key && added === 0)) break;
  }
  return out;
}
