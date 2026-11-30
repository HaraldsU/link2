# link2 browser extension: design

Status: approved and built. Items marked **(call)** are Claude's proposals; everything else was decided by the owner or follows from the existing project.

## Intent
Offer link2 as a browser extension on stores that don't charge to publish. The user clicks the toolbar icon and gets every external link on the page they are viewing. The owner didn't state a further goal.

## Goals
- Publishable packages for Firefox, Edge and Opera. Edge and Opera share one Chromium package.
- List the current tab's links, including ones the page added with JavaScript.
- Share the extraction, classification, sorting and filtering code with the website.
- Build with red/green TDD, like the website.

## Non-goals
- Chrome Web Store ($5 fee) and Safari ($99/year). The Chromium package should still load in Chrome.
- Firefox for Android **(call)**.
- A URL box, side panel, full-tab view, toolbar count or keyboard shortcut.
- Store uploads, README changes and deployment docs. The owner does these.

## Anti-goals
- Any install-time warning about reading all sites.
- Any network request, including to the link2 Worker, and any analytics **(call)**.
- Any change to how the live website behaves, or extension files being served from link2.dev.

## Approaches
| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Separate popup UI reusing `src/core/` | About 150 lines of UI, some similar to the website's, but the website stays untouched |
| B | Extend the website's `mount()` | One UI file, but many extension branches and risk to the live site |
| C | Framework such as WXT | Handles packaging, but adds a bundler to a project without one |

The owner picked A. It stays in this repo.

## Interface
```
┌─────────────────────────────────────────────┐
│ [2] link2  en.wikipedia.org              ☾  │
│ [Filter links…        ] [Options] [Copy all]│
│ 12 external links · Most repeated first     │
├─────────────────────────────────────────────┤
│ w3.org/People/Berners-Lee/WorldWideWeb… ×2  │
└─────────────────────────────────────────────┘
```
- **Size (call):** 420 px wide, at most 560 px tall. Only the list scrolls.
- **Header:** icon, name, page hostname, theme toggle. The theme follows the OS until toggled, then is remembered.
- **Controls:** filter, Options and Copy all. Options expands to show sort (all seven modes), "Show duplicates" and "Treat subdomains as separate sites". It starts closed each time **(call)**. Sort and toggles are remembered; the filter is not **(call)**.
- **Count line:** "12 external links", or "3 of 12 external links" when filtered. A non-default sort's label is appended.
- **Rows:** one line with the URL, minus `http(s)://` and `www.`, cut off with an ellipsis, plus ×N when repeated. Hovering shows the full URL and link text. Grouped sorts show the site headings. The filter also searches the hidden link text.
- **Click:** opens a background tab next to the current one; the popup stays open. Ctrl, Shift and middle click keep the browser's normal behavior **(call)**.
- **Copy all:** copies the shown URLs, one per line; the button briefly says "Copied N".

| State | Message |
|---|---|
| Reading | Reading page… |
| No links | No external links found on this page. |
| Page still loading after 3 s | This page is still loading, so some links may be missing. |
| No match | No links match the filter. |
| Not an http(s) page | link2 works on regular web pages. Open a website and try again. |
| Browser refuses access | Your browser doesn't let extensions read this page. |

## How it works
1. Clicking the icon opens the popup, which grants `activeTab` for that tab.
2. `extension/lib/read-tab.js` finds the active tab and runs a small function in it that returns `document.documentElement.outerHTML` and `document.URL`.
3. The popup parses the HTML with `DOMParser`, which runs no scripts, then uses `collectLinks`, `classifyLinks`, `filterLinks` and `sortLinks`.
4. Page content is only ever inserted with `textContent` or as a link property, never as HTML.

Links inside frames, shadow DOM and `<noscript>` are not included. If the page hasn't loaded after 3 seconds, it is read as it is.

**Permissions:** `activeTab` and `scripting` only. No background script, content scripts or host permissions.

**Preferences:** the existing `createStorage()` over the popup's own `localStorage` **(call)**. It needs no permission and can be read before first paint. Clearing browser data may reset preferences.

## Files
```
extension/
  manifest.json          shared Manifest V3
  manifest.firefox.json  Firefox-only keys, merged in by the build
  popup.html  popup.css  popup.js
  theme.js               applies the saved theme before first paint
  icons/                 16, 32, 48, 128 px PNGs made from web/icon.svg
  lib/read-tab.js        active tab → { html, finalUrl }, with browser APIs injected
  lib/view.js            pure: short URL, count line, row title, error messages
scripts/build-extension.js
test/extension/          reader, view, manifest and build tests
```
- The build copies files, unmodified, to `dist/firefox/` and `dist/chromium/`, keeping `extension/` and `src/` side by side so imports still resolve. No bundling or minifying.
- `web-ext` becomes a dev dependency, for linting and making the ZIPs **(call)**.
- New scripts: `build:ext` and `package:ext` (builds, then writes ZIPs to `dist/`).
- `.assetsignore` gains `extension`, `scripts`, `dist` and `docs`; `.gitignore` gains `dist/`. This must land before the next deploy, because `docs/` is already in the asset folder.

**Manifest (calls):** name "link2 – External Link Lister"; version 1.0.0. Firefox ID `link2@link2.dev`, which can't be changed after publishing. Firefox minimum 140.0, with data collection declared as `none`. `gecko_android` is omitted, so it is desktop only.

## Verification
- Every testable unit is seen failing first. The existing 118 tests keep passing.
- Manifest tests pin the permissions. Build tests check that every file a manifest, page or import refers to exists in each package.
- `web-ext lint` reports no errors on the Firefox package.
- Manual check in Firefox and Chromium, both installed here: Wikipedia, example.com (its JavaScript link should appear), a browser page, every sort and toggle, copy, and background tabs. Edge and Opera aren't installed, so the owner should try the Chromium package there before uploading.
- `wrangler deploy --dry-run` confirms no new files are uploaded.

## Left to the builder
Exact styling within the site's existing color tokens, and helper names.
