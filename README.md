<p align="center">
  <img src="web/icon.svg" width="72" height="72" alt="link2 icon">
</p>

<h1 align="center">link2</h1>
<p align="center"><b>External Link Lister</b>: paste a page URL and get every outgoing link on that page.</p>

---

link2 lists every **external** link on a web page, meaning the links that point to a different website rather than to other pages of the same site. By default they're shown in the order they appear on the page. Use it to audit outbound links, check a page's sources and references, or collect the sites a page links to.

It runs on Cloudflare Workers, with plain ES modules, no build step and no framework. The core logic is kept separate from the UI, DOM and network code.

## Features

- **External links only.** A link counts as external when it goes to a different *site* (registrable domain), so `www.example.com`, `blog.example.com` and `example.com` count as the same site. A toggle treats subdomains as separate sites instead.
- **Duplicates collapsed** into one row with a **×N** badge. A toggle shows every occurrence instead.
- **Seven sort modes:**
  | Mode | What it does |
  |---|---|
  | Order of appearance | Page order (default) |
  | Alphabetical | By URL, ignoring `http(s)://` and `www.` |
  | Most repeated first | Highest ×N first |
  | Grouped by site | Site groups in order of first appearance, links in page order |
  | By site, A–Z | Groups A–Z, links sorted by path |
  | Most-linked site first | Groups ordered by how many links point to them |
  | By site, most repeated first | Groups in order of first appearance, links by ×N |
- **Quick filter.** Space-separated terms must all match the URL or the anchor text.
- **Copy all** copies the currently shown URLs, one per line.
- **Light/dark theme.** It follows your OS setting until you use the toggle, and the choice is remembered.
- **Shareable results.** The address bar stays in sync with `?url=…`, so you can bookmark or share a result.
- **Search-engine ready:**
  - canonical URL, meta description, Open Graph and Twitter cards, and a preview image
  - JSON-LD structured data
  - a generated `robots.txt` and `sitemap.xml`

## Quick start

Requires **Node.js 22+**.

```sh
npm install
npm run dev      # wrangler dev → http://localhost:8787
npm test         # node --test, no extra test framework
```

## How it works

```
 browser                                   Cloudflare Worker
 ───────                                   ─────────────────
 web/app.js ── GET /api/fetch?url=… ──▶  worker/index.js
                                           ├─ validate target (SSRF guard)
                                           ├─ fetch page, follow redirects
                                           └─ return { html, finalUrl, status }
 DOMParser(html)
   → collectLinks(doc)        src/core/extract.js
   → classifyLinks(...)       src/core/classify.js  (resolve, keep http(s), drop same-site, dedupe)
   → filterLinks(...)         src/core/filter.js
   → sortLinks(...)           src/core/sort.js
   → render
```

The browser can't download other sites' pages directly because of CORS, so the Worker fetches the raw HTML. All parsing and link logic runs in the browser.

### Limitation: raw HTML only

link2 reads the page's HTML as the server sends it. **Links that a page adds later with JavaScript are not included.** For example, the "Learn more" link on `example.com` is injected by a script, so link2 finds no links there.

### The fetch API

`GET /api/fetch?url=<page URL>`

| Status | Meaning |
|---|---|
| `200` | `{ "html": "...", "finalUrl": "https://…", "status": 200 }` |
| `400` | Missing or invalid URL, or a blocked target (including blocked redirect targets) |
| `405` | Method other than `GET` |
| `413` | Page larger than 5 MB |
| `415` | Not an HTML page (`text/html` or `application/xhtml+xml`) |
| `502` | Network error, upstream HTTP error, or more than 5 redirects |
| `504` | No response within 10 s |

Errors return `{ "error": "<message>" }`. All API responses are sent with `X-Robots-Tag: noindex`.

**SSRF protection** (`worker/validate.js`). Only `http(s)` URLs on the default ports, without embedded credentials, are allowed. The following are refused:
- `localhost`, and `.local`, `.internal` and `.home.arpa` hosts
- single-label hosts
- private, loopback, link-local, CGNAT, multicast and reserved IPv4 addresses, including alternate spellings such as `2130706433`
- loopback, ULA, link-local, multicast and IPv4-mapped IPv6 addresses

Redirects are followed **manually**, and every hop is validated again, so a public URL can't redirect into a private address.

### Routes

| Path | Served by |
|---|---|
| `/` | Worker: `web/index.html` with `{{SITE_URL}}` filled in |
| `/web/`, `/web/index.html` | Worker: `301` to `/`, keeping the query string |
| `/api/fetch` | Worker: the fetch API above |
| `/robots.txt`, `/sitemap.xml` | Worker: generated |
| everything else | Static assets from the repo root, minus whatever `.assetsignore` excludes |

The repo root is the asset directory, so `web/` and `src/` are served from the same origin. That lets the UI import `src/core/*` directly, with no bundler. `.assetsignore` keeps `worker/`, `test/`, `icons/`, config files and similar from being served.

## Project structure

```
src/
  core/            Pure logic: no DOM globals, no fetch, no storage
    extract.js       collectLinks(doc) → { links: [{href, text}], baseHref }
    classify.js      classifyLinks(raw, pageUrl, opts) → [{url, host, site, text, index, count}]
    site.js          siteOf(hostname): registrable-domain heuristic (with co.uk, github.io, …)
    sort.js          SORT_MODES and sortLinks(links, mode) → [{site, links}]
    filter.js        filterLinks(links, query)
    input.js         normalizeInput(text) → https URL or null
  fetchers/
    worker.js        fetchPage(url) through /api/fetch
  platform/
    storage.js       async get/set/remove over localStorage
web/
  index.html       Page, SEO tags, crawlable explanatory content
  app.js           UI glue, exports mount({ fetchPage, storage })
  main.js          Website entry: wires the Worker fetcher and localStorage into mount()
  styles.css       Theme tokens (light/dark) and layout
  icon.svg, apple-touch-icon.png, og-image.png
worker/
  index.js         Routes, fetch proxy, robots.txt and sitemap.xml
  validate.js      SSRF guard
test/              node --test suites (core, worker, adapters, page SEO guards)
icons/             Icon design candidates and preview.html (not served)
```

## Testing

```sh
npm test
```

The test suite has **118 tests** across the core modules, the Worker (fetch, redirects, size and time limits, SEO routes, using a mocked `fetch`), the SSRF guard, the storage and fetcher adapters, and guard tests for `web/index.html` (SEO tags, valid JSON-LD, root-absolute asset paths). The code was written test-first.

## License

[MIT](LICENSE) © 2026 HaraldsU
