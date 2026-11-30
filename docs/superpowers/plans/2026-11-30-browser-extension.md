# link2 Browser Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A popup extension that lists the current tab's external links, packaged for Firefox and for Edge/Opera.

**Architecture:** A new popup in `extension/` reads the active tab's HTML with `chrome.scripting` and runs the unchanged `src/core/` modules on it. Browser APIs are injected into small, testable modules; `popup.js` only wires them to the DOM. A copy-only script assembles `dist/firefox/` and `dist/chromium/`.

**Tech Stack:** Plain ES modules, Manifest V3, `node --test`, `web-ext` 10.x (dev only).

**Spec:** `docs/superpowers/specs/2026-11-30-browser-extension-design.md`

## Global Constraints
- Permissions are exactly `["activeTab", "scripting"]`. No host permissions, content scripts or background script.
- No network requests, analytics, bundling, minifying, inline scripts or remote code.
- Page content reaches the DOM only through `textContent` or link properties.
- `web/`, `worker/` and `src/` are not modified, and neither is `README.md`.
- Firefox ID `link2@link2.dev`, `strict_min_version` `140.0`, no `gecko_android`.
- Name `link2 – External Link Lister`, version `1.0.0`.
- Red/green for every unit: see the new test fail for the expected reason, then write the code, then run all of `npm test`.
- Work on branch `feature/browser-extension`. Commit locally after each task; push or open a PR only when the owner asks. Use the session's commit attribution line.

## Review Focus
1. **Several links opened in a row:** tabs appear left to right in click order, not reversed (Task 3).
2. **The script runs but returns nothing** (`[]`, `null` or no `html`): show the "doesn't let extensions read" message, not a crash (Task 2).
3. **No tab, or a tab with no URL:** show the "regular web pages" message (Task 2).
4. **Corrupt or outdated saved preferences:** fall back to defaults (Task 4).
5. **A link with no text:** the tooltip is the URL alone, with no blank line (Task 4).

---

### Task 1: Keep extension files off the website

**Files:** Modify `.assetsignore`, `.gitignore`. Test: `test/extension/ignore.test.js`.

- [ ] **Step 1: Write the failing tests.** Split each file into trimmed lines:
  - `'.assetsignore excludes extension, scripts, dist and docs'`: includes each of the four names.
  - `'.gitignore excludes dist/'`: includes `dist/`.
- [ ] **Step 2:** Run `npm test`. Expected: both fail on the missing entries, 118 pass.
- [ ] **Step 3:** Add the entries.
- [ ] **Step 4:** Run `npm test`. Expected: 120 pass.
- [ ] **Step 5: Commit** `Keep extension and docs files out of site assets`, including the spec and this plan.

### Task 2: Read the active tab

**Files:** Create `extension/lib/read-tab.js`. Test: `test/extension/read-tab.test.js`.

**Interfaces — Produces:**
- `createTabReader({ tabs, scripting }) → async () => ({ html: string, finalUrl: string, tab: object })`
- `class ReadError extends Error` with `code: 'unsupported' | 'blocked'`
- `snapshot() → { html, url }`: self-contained, because the browser serializes it into the page.

- [ ] **Step 1: Write the failing tests**, with fakes recording their arguments:

```js
const tab = { id: 7, index: 2, url: 'https://a.example/p' };
const reader = (t, exec) => createTabReader({
  tabs: { query: async () => (t ? [t] : []) },
  scripting: { executeScript: exec },
});
const ok = async () => [{ result: { html: '<a>', url: 'https://a.example/p2' } }];

test('returns the tab HTML and its current URL', async () => {
  assert.deepEqual(await reader(tab, ok)(), { html: '<a>', finalUrl: 'https://a.example/p2', tab });
});
for (const bad of [null, { id: 1 }, { id: 1, url: 'about:addons' }, { id: 1, url: 'chrome://x' }, { id: 1, url: 'file:///x.html' }]) {
  test(`unsupported: ${bad?.url ?? JSON.stringify(bad)}`, () =>
    assert.rejects(reader(bad, ok)(), { name: 'ReadError', code: 'unsupported' }));
}
for (const res of [[], [{}], [{ result: null }], [{ result: { url: 'https://a.example/' } }]]) {
  test(`blocked: ${JSON.stringify(res)}`, () =>
    assert.rejects(reader(tab, async () => res)(), { name: 'ReadError', code: 'blocked' }));
}
test('a refused script is reported as blocked', () =>
  assert.rejects(reader(tab, async () => { throw new Error('Cannot access'); })(), { code: 'blocked' }));
```

  Also:
  - `'queries the active tab of the current window'`: query receives `{ active: true, currentWindow: true }`.
  - `'runs snapshot in that tab'`: executeScript receives `{ target: { tabId: 7 }, func: snapshot }`.
  - `'snapshot uses only page globals'`: rebuild it with `new Function('document', 'return (' + snapshot + ')()')`, pass `{ documentElement: { outerHTML: '<html>' }, URL: 'https://a.example/' }`, and expect `{ html: '<html>', url: 'https://a.example/' }`.
- [ ] **Step 2:** Run `npm test`. Expected: fails, module not found.
- [ ] **Step 3:** Implement. Check that `tab.url` is http(s) before injecting.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `Add active-tab reader`.

### Task 3: Open links in background tabs

**Files:** Create `extension/lib/open-tab.js`. Test: `test/extension/open-tab.test.js`.

**Interfaces — Produces:**
- `createTabOpener(tabs, sourceTab) → async (url) => void`
- `isPlainClick(event) → boolean`

- [ ] **Step 1: Write the failing tests:**
  - `'opens without focus, right after the source tab'`: source index 2, create receives `{ url, active: false, index: 3 }`.
  - `'later links open after earlier ones'`: three calls give indexes 3, 4, 5, even when called without awaiting.
  - `'a failed open does not use up a position'`: the first create rejects; the opener rejects and the next awaited call uses index 3.
  - `'only an unmodified left click is plain'`: true for `{ button: 0 }`; false for button 1 and for each of `ctrlKey`, `metaKey`, `shiftKey`, `altKey`.
- [ ] **Step 2:** Run `npm test`. Expected: fails, module not found.
- [ ] **Step 3:** Implement. Increment the offset before awaiting and decrement on rejection.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `Add background tab opener`.

### Task 4: Popup text and preferences

**Files:** Create `extension/lib/view.js`. Test: `test/extension/view.test.js`.

**Interfaces — Produces:**
- `shortUrl(url) → string`
- `rowTitle({ url, text }) → string`
- `countLine(shown: number, total: number, sort: string) → string`
- `errorMessage(err) → string`
- `normalizePrefs(raw) → { sort, showDuplicates, subdomainsSeparate }`

- [ ] **Step 1: Write the failing tests** (one `test` per function):

```js
assert.equal(shortUrl('https://www.W3.org/TR/?a=1#b'), 'W3.org/TR/?a=1#b');
assert.equal(shortUrl('http://wwwhat.example/'), 'wwwhat.example/');

assert.equal(rowTitle({ url: 'https://a.example/', text: 'Home' }), 'https://a.example/\nHome');
assert.equal(rowTitle({ url: 'https://a.example/', text: '' }), 'https://a.example/');

assert.equal(countLine(12, 12, 'appearance'), '12 external links');
assert.equal(countLine(1, 1, 'appearance'), '1 external link');
assert.equal(countLine(3, 12, 'appearance'), '3 of 12 external links');
assert.equal(countLine(12, 12, 'repeats'), '12 external links · Most repeated first');

assert.equal(errorMessage({ code: 'unsupported' }), 'link2 works on regular web pages. Open a website and try again.');
assert.equal(errorMessage({ code: 'blocked' }), 'Your browser doesn\'t let extensions read this page.');
assert.equal(errorMessage(new Error('x')), 'Something went wrong.');

const defaults = { sort: 'appearance', showDuplicates: false, subdomainsSeparate: false };
for (const raw of [null, undefined, 'x', 5, [], { sort: 'gone', showDuplicates: 'yes' }]) assert.deepEqual(normalizePrefs(raw), defaults);
assert.deepEqual(normalizePrefs({ sort: 'alpha', showDuplicates: true, extra: 1 }), { ...defaults, sort: 'alpha', showDuplicates: true });
```

- [ ] **Step 2:** Run `npm test`. Expected: fails, module not found.
- [ ] **Step 3:** Implement, taking labels from `SORT_MODES`.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `Add popup view helpers`.

### Task 5: Popup page and manifest

**Files:** Create `extension/manifest.json`, `manifest.firefox.json`, `popup.html`, `popup.css`, `popup.js`, `theme.js` and `icons/icon-{16,32,48,128}.png`. Tests: `test/extension/manifest.test.js`, `test/extension/popup.test.js`.

**Interfaces — Consumes:** Tasks 2–4; `collectLinks`, `classifyLinks`, `filterLinks`, `sortLinks`, `SORT_MODES`, `createStorage`.
**Produces:** manifest paths relative to the package root (`extension/popup.html`, `extension/icons/icon-16.png`).

- [ ] **Step 1: Write the failing manifest tests:**
  - Shared manifest: `manifest_version` 3; the exact name, version and permissions; `action.default_popup` `extension/popup.html`; icons for all four sizes under both `icons` and `action.default_icon`.
  - Description is `List every external link on the current page. Sort, filter and copy them in one click.` and is at most 132 characters.
  - None of `host_permissions`, `optional_host_permissions`, `content_scripts`, `background`, `content_security_policy`.
  - Firefox manifest deep-equals:

```json
{ "browser_specific_settings": { "gecko": { "id": "link2@link2.dev", "strict_min_version": "140.0", "data_collection_permissions": { "required": ["none"] } } } }
```

  - Each icon is a PNG whose IHDR width and height (bytes 16–23) match its name.
- [ ] **Step 2: Write the failing popup tests**, reading source text:
  - No inline `<script>`, `on*=` attribute or `http(s)://` resource reference in `popup.html`.
  - `theme.js` is a classic script in `<head>`, before the stylesheet.
  - IDs present: `host`, `theme-toggle`, `filter`, `options-btn`, `copy-btn`, `options`, `sort`, `dupes`, `subs`, `count`, `status`, `list`.
  - `options` starts `hidden`; `options-btn` has `aria-controls="options"` and `aria-expanded="false"`; `status` has `role="status"`; `filter` has an `aria-label`.
  - `popup.js` and `lib/*.js` contain none of `innerHTML`, `insertAdjacentHTML`, `fetch(`, `XMLHttpRequest`.
  - Every custom property in `popup.css` has the same light and dark values as `web/styles.css`.
- [ ] **Step 3:** Run `npm test`. Expected: both files fail on missing files.
- [ ] **Step 4:** Create the manifests, and the icons with `rsvg-convert -w N -h N web/icon.svg`.
- [ ] **Step 5:** Write `theme.js` (same logic as the inline script in `web/index.html`) and `popup.html`/`popup.css`: body 420 px wide, at most 560 px tall; only `#list` scrolls; rows one line with ellipsis; `[hidden]` always wins.
- [ ] **Step 6:** Write `popup.js`:
  - Load prefs through `normalizePrefs`; fill the sort list; show `Reading page…`; read the tab. On failure show `errorMessage` and disable filter, Options and Copy all.
  - Render as `web/app.js` does, with row links from `shortUrl`/`rowTitle`, `rel="noopener noreferrer"` and `target="_blank"`. Empty states: `No external links found on this page.` and `No links match the filter.`
  - Plain click: `preventDefault()`, then the tab opener. Keyboard Enter arrives as a plain click and behaves the same.
  - Options toggles `hidden` and `aria-expanded`. Copy all shows `Copied N` for 1400 ms, or `Copy failed` if the clipboard refuses.
  - Theme toggle behaves as in `web/app.js`, saving under `theme`.
- [ ] **Step 7:** Run `npm test`. Expected: all pass.
- [ ] **Step 8: Commit** `Add extension popup and manifests`.

### Task 6: Build and package

**Files:** Create `scripts/build-extension.js`. Modify `package.json`, `package-lock.json`. Test: `test/extension/build.test.js`.

**Interfaces — Produces:** `buildExtension({ root, outDir }) → Promise<void>`, writing `outDir/firefox` and `outDir/chromium`; runs on the repo when executed directly.

- [ ] **Step 1: Write the failing tests**, building into an `fs.mkdtemp` folder that is removed afterwards:
  - Chromium `manifest.json` deep-equals the shared one; Firefox's equals the shared one plus the Firefox keys.
  - For each package, every file named by the manifest, by `popup.html`, and recursively by `import` from `popup.js` exists inside the package.
  - Copied `.js` files are byte-identical to their sources.
  - Top level is exactly `LICENSE`, `extension`, `manifest.json`, `src`; `extension/` holds no manifest; `src/` holds only `core` and `platform`.
  - A leftover file from an earlier build is gone after rebuilding.
- [ ] **Step 2:** Run `npm test`. Expected: fails, module not found.
- [ ] **Step 3:** Implement with `node:fs/promises` (`rm` only the two package folders, then `cp`).
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Run `npm install -D web-ext@^10.8.0` and add scripts:

```json
"build:ext": "node scripts/build-extension.js",
"lint:ext": "npm run build:ext && web-ext lint -s dist/firefox",
"package:ext": "npm run build:ext && web-ext build -s dist/firefox -a dist -n link2-firefox.zip -o && web-ext build -s dist/chromium -a dist -n link2-chromium.zip -o"
```

- [ ] **Step 6:** Run `npm run lint:ext`. Expected: 0 errors; report any warnings.
- [ ] **Step 7:** Run `npm run package:ext`, then `unzip -l` on both ZIPs. Expected: `manifest.json` at the top level of each.
- [ ] **Step 8: Commit** `Add extension build and packaging`.

### Task 7: Verify in real browsers

- [ ] **Step 1:** Firefox: `npx web-ext run -s dist/firefox`. Chromium: load `dist/chromium` unpacked at `chrome://extensions`.
- [ ] **Step 2:** In each, check:
  - Wikipedia "Web browser": links listed, long URLs on one line, tooltips.
  - `example.com`: its JavaScript-added link appears.
  - All seven sorts, both toggles, filter, Copy all.
  - Three clicks in a row: background tabs in order, popup still open. Middle click still works.
  - Theme, sort and toggles survive reopening; the filter doesn't.
  - `about:addons` / `chrome://extensions`: "regular web pages" message. `addons.mozilla.org` in Firefox: "doesn't let extensions read" message.
  - No install warning about all sites.
- [ ] **Step 3:** For any bug, add a failing test first where the code is testable, then fix it.
- [ ] **Step 4:** Run `npx wrangler deploy --dry-run` with debug logging. Expected: no uploaded path under `docs`, `extension`, `scripts` or `dist`.
- [ ] **Step 5:** Run `npm test`, then report results and both ZIP paths. The owner tries the Chromium package in Edge and Opera before uploading.
