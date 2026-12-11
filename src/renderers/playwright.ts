import type { Renderer } from "../core/context.js";

/**
 * Optional browser renderer for JS-rendered pages and Cloudflare challenges.
 * Install separately: `npm i playwright && npx playwright install chromium`.
 * (On a phone app you'd swap this for a WebView-based Renderer; same interface.)
 */
export class PlaywrightRenderer implements Renderer {
  private browser: any;

  async render(url: string, opts: { waitFor?: string; timeoutMs?: number } = {}): Promise<string> {
    const pkg = "playwright";
    const { chromium } = await import(pkg);
    this.browser ??= await chromium.launch({ headless: true });
    const page = await this.browser.newPage();
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: opts.timeoutMs ?? 30_000 });
      if (opts.waitFor) await page.waitForSelector(opts.waitFor, { timeout: opts.timeoutMs ?? 30_000 });
      else await page.waitForLoadState("networkidle").catch(() => {});
      return await page.content();
    } finally {
      await page.close();
    }
  }

  async close() {
    await this.browser?.close();
    this.browser = undefined;
  }
}
