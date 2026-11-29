# Plan: External Link Lister (website, extension-ready)

## Context
The user wants a website: paste a page URL, press Enter, and get every outgoing **external** link on that exact page (links to a different website, not other pages of the same one). The list is in order of appearance by default, with other sort options. It needs a light/dark toggle that defaults to the system preference. The functionality will later move into a browser extension, so the core must be reusable there.

Decisions made with the user:
- **Fetching:** a Cloudflare Worker, because browsers block cross-origin page downloads (CORS).
- **Rendering:** raw HTML only, with no headless browser.

The repo is empty: no commits, and Node and npm are available.

## Architecture (extension-ready by design)
Plain ES modules with **no build step and no framework**, so the same files can be loaded unchanged by an extension popup. The project has three layers:

1. **`src/core/`**: pure logic with no DOM globals, no `fetch` and no storage. The extension reuses it as-is.
2. **`src/fetchers/`**: one interface, `fetchPage(url) → { html, finalUrl }`. The website uses the Worker. The extension will add a fetcher that reads the active tab's live DOM instead, which also picks up links added by JavaScript.
3. **`web/`**: the UI. It reaches the fetcher and storage only through small adapters.

### Files
```
package.json            # devDependency: wrangler; scripts: dev, deploy, test
wrangler.toml           # Worker + static assets (serves web/ and src/ from the same origin, so no CORS config is needed)
worker/index.js         # GET /api/fetch?url=…  (everything else → static assets)
src/core/extract.js     # collectLinks(doc) → [{href, text}] in DOM order (a, area; <base href> respected)
src/core/classify.js    # classifyLinks(rawLinks, pageUrl, opts) → [{url, host, site, text, index, count}]
src/core/sort.js        # sortLinks(links, mode)
src/core/site.js        # siteOf(hostname): registrable-domain heuristic
src/fetchers/worker.js  # fetchPage via /api/fetch
src/platform/storage.js # get/set prefs (localStorage now; chrome.storage later)
web/index.html, web/app.js, web/styles.css
test/*.test.js          # node --test for classify/sort/site
```

### Core rules (`classify.js`, `site.js`)
- Resolve each href against `finalUrl` after redirects (the Worker returns it), so relative links resolve correctly.
- Keep only `http:` and `https:` links. Drop `mailto:`, `tel:`, `javascript:`, `#…` and other non-web schemes.
- **External** means the link's *site* differs from the page's site. A site is the registrable domain, so `www.`, `blog.example.com` and `example.com` all count as the same site. It is computed with a heuristic: the last two labels, or the last three for a small built-in list of 2-level suffixes such as `co.uk`, `com.au`, `github.io` and similar. An option, "Treat subdomains as separate sites", is off by default.
- **Duplicates:** collapsed by default, keeping the first appearance, with a ×N count badge. A toggle shows every occurrence.

### Sort modes (`sort.js`)
1. **Order of appearance** (default)
2. **Alphabetical**, by full URL
3. **Grouped by site**, *(suggested)*: links to the same external site sit together under a site header. Groups are ordered by first appearance, and links inside a group keep page order.
4. **By site, A–Z**, *(suggested)*: groups ordered alphabetically by site, links sorted by path, so similar pages such as `/docs/a` and `/docs/b` end up next to each other.
5. **Most-linked site first**, *(suggested)*: groups ordered by how many links point to each site.

### Worker (`worker/index.js`)
- Validates the URL: only `http(s)`. It refuses `localhost`, IP literals in private, loopback or link-local ranges, and non-default ports, to prevent SSRF.
- `fetch` uses `redirect: "follow"`, a 10 s timeout and a browser-like User-Agent.
- Accepts only `text/html` and `application/xhtml+xml` responses, with a 5 MB cap.
- Returns JSON `{ html, finalUrl, status }` and clear error messages for blocked, timed-out, non-HTML or failed requests.

### UI (`web/`)
- One input, with `type=url` and a placeholder like "Paste a page URL and press Enter". Enter submits. If the user omits the scheme, `https://` is added.
- **Toolbar:** a sort dropdown, the duplicates toggle, the subdomain toggle, a quick filter text box, the link count, "Copy all" (newline-separated) and a theme toggle.
- **Result rows:** the clickable URL (opens in a new tab, `rel="noopener noreferrer"`), its anchor text, and the host.
- Loading, empty and error states.
- **Theme:** CSS custom properties. With no saved choice it follows `prefers-color-scheme` and reacts to live changes. The toggle stores an explicit `light` or `dark` value through `storage.js` and sets `data-theme` on `<html>`. Applying the theme before first paint avoids a flash.
- Sort and toggle preferences are saved through `storage.js`.
- The query string `?url=` is kept in sync, so results can be shared and bookmarked. The extension will ignore this.

### Future extension path (not built now)
- A Manifest V3 popup loads `web/` files.
- A `src/fetchers/activeTab.js` fetcher uses `chrome.scripting.executeScript` to run `collectLinks(document)` on the live page.
- `storage.js` switches to `chrome.storage`.
- No changes to `src/core/`.

## Verification
- `npm test`: `node --test` covering classify (relative and absolute links, base href, schemes, www and subdomains, co.uk), sort modes and duplicate collapsing.
- `npx wrangler dev`, then open `http://localhost:8787`:
  - Try `https://en.wikipedia.org/wiki/Web_browser` (many external links) and `https://example.com` (one external link).
  - Check every sort mode, the filter, the duplicates and subdomain toggles, and Copy all.
  - Check the theme: follows the OS by default, the toggle overrides it and persists across reloads.
  - Check errors: an invalid URL, `http://localhost`, and a non-HTML URL such as a `.png`.
- Deploying (`npx wrangler deploy`) needs the user's Cloudflare login. I'll leave that to the user and won't run it.
