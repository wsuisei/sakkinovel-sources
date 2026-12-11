# sakkinovel-sources

Tachiyomi-style source system for novels (TypeScript, Node 18+).

    npm install
    npm test            # offline, uses a fake network
    npm run cli -- sources
    npm run cli -- test novelbin     # LIVE smoke test: search -> details -> chapters -> content

## Layout
- `src/core/`      contract + shared machinery (never edited when adding a source)
  - `source.ts`    `NovelSource`, `Extension`, `BaseSource`
  - `registry.ts`  register / load extensions, `searchAll`, per-source HTTP + settings
  - `http.ts`      per-host rate limit, retries, Cloudflare detection
  - `structure.ts` selector fallbacks + `StructureChangedError` + health reporting
  - `pagination.ts`, `html.ts`, `health.ts`
- `src/sources/<id>/index.ts`  one folder per website (default export = Extension)
- `src/renderers/` optional browser renderer for JS pages / anti-bot (Playwright)

## Add a source
1. Copy `src/sources/novelbin/` to `src/sources/<newid>/`.
2. Change `meta` (unique `id`, `baseUrl`), then fix selectors for the 5 methods.
3. Add it to `src/sources/index.ts` (or ship it as a compiled folder and call `registry.loadFromDirectory(dir)`).
4. Add a fixture test, run `npm run cli -- test <newid>`.

## Design rules
- Stored URLs are site-relative, so domain changes don't break libraries (`settings.baseUrl` overrides the domain).
- Every selector is a list: first = current layout, rest = old layouts. Fallback used => `degraded`; nothing matched => `broken` + `StructureChangedError`.
- `registry.health.status(id)` tells the UI which sources need an update; `selfTest()` checks a source live.
- Prefer a site's JSON API over HTML scraping when it has one (see `wetriedtls`).
